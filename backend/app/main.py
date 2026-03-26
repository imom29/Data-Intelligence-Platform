from __future__ import annotations

import asyncio
import json
import logging
import os
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import (
    get_dataset,
    get_query_log,
    initialize_metadata_tables,
    insert_dataset,
    insert_query_log,
    list_datasets,
    list_query_logs,
)
from .models import DatasetItem, QueryRequest, QueryResponse, UploadResponse
from .services.ai_service import ai_service
from .services.chart_service import infer_chart_config
from .services.duckdb_service import execute_select, get_sample_rows, ingest_csv, safe_table_name
from .services.sql_validator import SQLValidationError, validate_schema_references


@asynccontextmanager
async def lifespan(_: FastAPI):
    os.makedirs(settings.upload_dir, exist_ok=True)
    initialize_metadata_tables()
    yield


app = FastAPI(title="Apicem", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

logger = logging.getLogger("apicem")
logging.basicConfig(level=logging.INFO)
cleanup_tasks: set[asyncio.Task[None]] = set()
CLARIFY_PREFIX = "CLARIFY:"
CANNOT_ANSWER_PREFIX = "CANNOT_ANSWER:"


@app.get("/health")
def health_check():
    return {"status": "ok"}


async def schedule_delete(file_path: Path, seconds: int = 3600) -> None:
    await asyncio.sleep(seconds)
    if file_path.exists():
        file_path.unlink(missing_ok=True)


@app.post(
    "/api/upload",
    response_model=UploadResponse,
    responses={422: {"description": "Invalid upload payload or CSV file."}},
)
async def upload_dataset(file: Annotated[UploadFile, File(...)]):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=422, detail="Only CSV files are supported.")

    content = await file.read()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=422,
            detail=f"File too large. Max allowed size is {settings.max_upload_mb} MB.",
        )

    dataset_id = str(uuid.uuid4())
    timestamp = datetime.now(timezone.utc).isoformat()

    upload_path = Path(settings.upload_dir) / f"{dataset_id}.csv"
    upload_path.write_bytes(content)

    try:
        _, schema, sample_rows, row_count = ingest_csv(dataset_id, upload_path)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Could not parse CSV: {exc}") from exc

    insert_dataset(
        dataset_id=dataset_id,
        name=Path(file.filename).stem,
        original_filename=file.filename,
        schema_json=schema,
        row_count=row_count,
        created_at=timestamp,
    )

    cleanup_task = asyncio.create_task(schedule_delete(upload_path))
    cleanup_tasks.add(cleanup_task)
    cleanup_task.add_done_callback(cleanup_tasks.discard)

    return UploadResponse(
        dataset_id=dataset_id,
        dataset_name=Path(file.filename).stem,
        row_count=row_count,
        schema=schema,
        sample_rows=sample_rows,
    )


@app.get("/api/datasets", response_model=list[DatasetItem])
def get_datasets():
    return list_datasets()


@app.post(
    "/api/query",
    response_model=QueryResponse,
    responses={
        400: {"description": "SQL execution failed."},
        404: {"description": "Dataset not found."},
        422: {"description": "Invalid query or validation failure."},
        503: {"description": "AI service unavailable."},
    },
)
def run_query(request: QueryRequest):
    if not request.query.strip():
        raise HTTPException(status_code=422, detail="Query cannot be empty.")

    dataset = get_dataset(request.dataset_id)
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    query_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    table_name = safe_table_name(request.dataset_id)

    schema: list[dict[str, str]] = dataset["schema_json"]
    sample_rows = get_sample_rows(table_name, limit=3)
    retry_count = 0
    try:
        sql = ai_service.generate_sql(table_name, schema, sample_rows, request.query)
    except Exception as exc:
        insert_query_log(
            query_id=query_id,
            dataset_id=request.dataset_id,
            raw_query=request.query,
            generated_sql=None,
            validation_pass=False,
            execution_ms=0,
            retry_count=0,
            success=False,
            error_msg=f"LLM error: {exc}",
            result_json=None,
            created_at=created_at,
        )
        raise HTTPException(status_code=503, detail="AI service unavailable. Please try again.") from exc

    if sql.startswith(CLARIFY_PREFIX):
        insert_query_log(
            query_id=query_id,
            dataset_id=request.dataset_id,
            raw_query=request.query,
            generated_sql=sql,
            validation_pass=False,
            execution_ms=0,
            retry_count=0,
            success=True,
            error_msg=None,
            result_json={"status": "clarify", "message": sql.removeprefix(CLARIFY_PREFIX).strip()},
            created_at=created_at,
        )
        return QueryResponse(query_id=query_id, status="clarify", message=sql.removeprefix(CLARIFY_PREFIX).strip())

    if sql.startswith(CANNOT_ANSWER_PREFIX):
        insert_query_log(
            query_id=query_id,
            dataset_id=request.dataset_id,
            raw_query=request.query,
            generated_sql=sql,
            validation_pass=False,
            execution_ms=0,
            retry_count=0,
            success=True,
            error_msg=None,
            result_json={"status": "cannot_answer", "message": sql.removeprefix(CANNOT_ANSWER_PREFIX).strip()},
            created_at=created_at,
        )
        return QueryResponse(
            query_id=query_id,
            status="cannot_answer",
            message=sql.removeprefix(CANNOT_ANSWER_PREFIX).strip(),
        )

    columns = [column["name"] for column in schema]

    start = time.perf_counter()
    validation_error = None
    for attempt in range(3):
        try:
            validate_schema_references(sql, table_name, columns)
            validation_error = None
            retry_count = attempt
            break
        except SQLValidationError as exc:
            validation_error = str(exc)
            if attempt == 2:
                break
            sql = ai_service.correct_sql(table_name, schema, sql, validation_error)

    if validation_error:
        insert_query_log(
            query_id=query_id,
            dataset_id=request.dataset_id,
            raw_query=request.query,
            generated_sql=sql,
            validation_pass=False,
            execution_ms=0,
            retry_count=2,
            success=False,
            error_msg=validation_error,
            result_json=None,
            created_at=created_at,
        )
        raise HTTPException(status_code=422, detail=validation_error)

    try:
        dataframe = execute_select(sql)
    except Exception as exc:
        insert_query_log(
            query_id=query_id,
            dataset_id=request.dataset_id,
            raw_query=request.query,
            generated_sql=sql,
            validation_pass=True,
            execution_ms=0,
            retry_count=retry_count,
            success=False,
            error_msg=str(exc),
            result_json=None,
            created_at=created_at,
        )
        raise HTTPException(status_code=400, detail="SQL execution failed.") from exc

    execution_ms = int((time.perf_counter() - start) * 1000)
    rows = dataframe.to_dict(orient="records")
    try:
        insight = ai_service.generate_insight(request.query, rows)
    except Exception:
        insight = "Query executed successfully."
    chart_config = infer_chart_config(rows)

    result_payload = {
        "sql": sql,
        "insight": insight,
        "rows": rows,
        "row_count": len(rows),
        "chart_config": chart_config.model_dump() if chart_config else None,
        "execution_ms": execution_ms,
    }

    insert_query_log(
        query_id=query_id,
        dataset_id=request.dataset_id,
        raw_query=request.query,
        generated_sql=sql,
        validation_pass=True,
        execution_ms=execution_ms,
        retry_count=retry_count,
        success=True,
        error_msg=None,
        result_json=result_payload,
        created_at=created_at,
    )

    logger.info(
        json.dumps(
            {
                "event": "query",
                "query_id": query_id,
                "dataset_id": request.dataset_id,
                "raw_query": request.query,
                "generated_sql": sql,
                "validation_pass": True,
                "retry_count": retry_count,
                "exec_ms": execution_ms,
                "success": True,
                "timestamp": created_at,
            }
        )
    )

    return QueryResponse(
        query_id=query_id,
        sql=sql,
        insight=insight,
        rows=rows,
        row_count=len(rows),
        chart_config=chart_config,
        execution_ms=execution_ms,
    )


@app.get("/api/query/{query_id}", responses={404: {"description": "Query not found."}})
def get_query(query_id: str):
    entry = get_query_log(query_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Query not found.")

    payload = entry.get("result_json")
    if not payload:
        return {
            "query_id": query_id,
            "status": "failed",
            "error": entry.get("error_msg"),
        }

    return {"query_id": query_id, **payload}


@app.get("/api/logs", responses={422: {"description": "Invalid limit value."}})
def get_logs(limit: int = 100):
    if limit <= 0 or limit > 1000:
        raise HTTPException(status_code=422, detail="Limit must be between 1 and 1000.")
    return list_query_logs(limit=limit)
