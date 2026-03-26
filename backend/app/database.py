import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

import duckdb

from .config import settings

os.makedirs(settings.upload_dir, exist_ok=True)
Path(settings.database_duckdb_path).parent.mkdir(parents=True, exist_ok=True)


def _sqlite_connection() -> sqlite3.Connection:
    connection = sqlite3.connect(settings.database_sqlite_path)
    connection.row_factory = sqlite3.Row
    return connection


def _to_json(value) -> str:
    return json.dumps(value, default=str)


@contextmanager
def sqlite_cursor():
    connection = _sqlite_connection()
    cursor = connection.cursor()
    try:
        yield cursor
        connection.commit()
    finally:
        cursor.close()
        connection.close()


duck = duckdb.connect(database=settings.database_duckdb_path)


def initialize_metadata_tables() -> None:
    with sqlite_cursor() as cursor:
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS datasets (
              id TEXT PRIMARY KEY,
              name TEXT,
              original_filename TEXT,
              schema_json TEXT,
              row_count INTEGER,
              created_at TIMESTAMP
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS query_logs (
              id TEXT PRIMARY KEY,
              dataset_id TEXT,
              raw_query TEXT,
              generated_sql TEXT,
              validation_pass BOOLEAN,
              execution_ms INTEGER,
              retry_count INTEGER,
              success BOOLEAN,
              error_msg TEXT,
              result_json TEXT,
              created_at TIMESTAMP
            )
            """
        )


def insert_dataset(
    dataset_id: str,
    name: str,
    original_filename: str,
    schema_json: list[dict[str, str]],
    row_count: int,
    created_at: str,
) -> None:
    with sqlite_cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO datasets (id, name, original_filename, schema_json, row_count, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (dataset_id, name, original_filename, _to_json(schema_json), row_count, created_at),
        )


def get_dataset(dataset_id: str) -> dict | None:
    with sqlite_cursor() as cursor:
        cursor.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,))
        row = cursor.fetchone()
        if not row:
            return None
        dataset = dict(row)
        dataset["schema_json"] = json.loads(dataset["schema_json"])
        return dataset


def list_datasets() -> list[dict]:
    with sqlite_cursor() as cursor:
        cursor.execute("SELECT * FROM datasets ORDER BY created_at DESC")
        rows = cursor.fetchall()
        datasets = []
        for row in rows:
            item = dict(row)
            item["schema_json"] = json.loads(item["schema_json"])
            datasets.append(item)
        return datasets


def insert_query_log(
    query_id: str,
    dataset_id: str,
    raw_query: str,
    generated_sql: str | None,
    validation_pass: bool,
    execution_ms: int,
    retry_count: int,
    success: bool,
    error_msg: str | None,
    result_json: dict | None,
    created_at: str,
) -> None:
    with sqlite_cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO query_logs (
              id, dataset_id, raw_query, generated_sql, validation_pass, execution_ms,
              retry_count, success, error_msg, result_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                query_id,
                dataset_id,
                raw_query,
                generated_sql,
                validation_pass,
                execution_ms,
                retry_count,
                success,
                error_msg,
                _to_json(result_json) if result_json else None,
                created_at,
            ),
        )


def get_query_log(query_id: str) -> dict | None:
    with sqlite_cursor() as cursor:
        cursor.execute("SELECT * FROM query_logs WHERE id = ?", (query_id,))
        row = cursor.fetchone()
        if not row:
            return None
        data = dict(row)
        data["result_json"] = json.loads(data["result_json"]) if data.get("result_json") else None
        return data


def list_query_logs(limit: int = 100) -> list[dict]:
    with sqlite_cursor() as cursor:
        cursor.execute("SELECT * FROM query_logs ORDER BY created_at DESC LIMIT ?", (limit,))
        rows = cursor.fetchall()
        results = []
        for row in rows:
            data = dict(row)
            data["result_json"] = json.loads(data["result_json"]) if data.get("result_json") else None
            results.append(data)
        return results
