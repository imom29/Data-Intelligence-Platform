from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class UploadResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    dataset_id: str
    dataset_name: str
    row_count: int
    schema_items: list[dict[str, str]] = Field(alias="schema")
    sample_rows: list[dict[str, Any]]


class DatasetItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    name: str
    original_filename: str
    row_count: int
    schema_items: list[dict[str, str]] = Field(alias="schema_json")
    created_at: datetime


class QueryRequest(BaseModel):
    dataset_id: str
    query: str = Field(min_length=1)


class ChartConfig(BaseModel):
    type: str
    x: str | None = None
    y: str | None = None


class QueryResponse(BaseModel):
    query_id: str
    status: str = "success"
    sql: str | None = None
    insight: str | None = None
    rows: list[dict[str, Any]] = Field(default_factory=list)
    row_count: int = 0
    chart_config: ChartConfig | None = None
    execution_ms: int = 0
    message: str | None = None


class QueryLogItem(BaseModel):
    id: str
    dataset_id: str
    raw_query: str
    generated_sql: str | None
    validation_pass: bool
    execution_ms: int
    retry_count: int
    success: bool
    error_msg: str | None
    created_at: datetime
