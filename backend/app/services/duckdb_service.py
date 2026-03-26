from __future__ import annotations

from pathlib import Path

from ..database import duck
from .sql_validator import SQLValidationError, enforce_select_only


def safe_table_name(dataset_id: str) -> str:
    return f"dataset_{dataset_id.replace('-', '_')}"


def ingest_csv(dataset_id: str, file_path: Path) -> tuple[str, list[dict[str, str]], list[dict], int]:
    table_name = safe_table_name(dataset_id)
    escaped_path = str(file_path).replace("'", "''")

    duck.execute(
        f"""
        CREATE OR REPLACE TABLE {table_name} AS
        SELECT * FROM read_csv_auto('{escaped_path}')
        """
    )

    schema_rows = duck.execute(f"DESCRIBE {table_name}").fetchall()
    schema = [{"name": row[0], "type": row[1]} for row in schema_rows]

    sample_df = duck.execute(f"SELECT * FROM {table_name} LIMIT 3").fetchdf()
    sample_rows = sample_df.to_dict(orient="records")

    row_count = duck.execute(f"SELECT COUNT(*) FROM {table_name}").fetchone()[0]
    return table_name, schema, sample_rows, int(row_count)


def execute_select(sql: str):
    try:
        enforce_select_only(sql)
    except SQLValidationError as exc:
        raise ValueError(str(exc)) from exc

    return duck.execute(sql).fetchdf()


def get_sample_rows(table_name: str, limit: int = 3) -> list[dict]:
    dataframe = duck.execute(f"SELECT * FROM {table_name} LIMIT {limit}").fetchdf()
    return dataframe.to_dict(orient="records")
