from collections.abc import Iterable

import sqlglot
from sqlglot import exp


class SQLValidationError(ValueError):
    pass


def enforce_select_only(sql: str) -> None:
    parsed = sqlglot.parse_one(sql, read="duckdb")
    if not isinstance(parsed, exp.Select):
        if not isinstance(parsed, exp.Subqueryable):
            raise SQLValidationError("Only SELECT statements are allowed.")


def validate_schema_references(sql: str, table_name: str, allowed_columns: Iterable[str]) -> None:
    parsed = sqlglot.parse_one(sql, read="duckdb")
    cte_names = {cte.alias_or_name for cte in parsed.find_all(exp.CTE) if cte.alias_or_name}
    table_names = {table.name for table in parsed.find_all(exp.Table)}

    if table_name not in table_names:
        raise SQLValidationError(f"Invalid table reference. Allowed table: {table_name}")

    disallowed_tables = sorted(table_names - {table_name} - cte_names)
    if disallowed_tables:
        raise SQLValidationError(f"Invalid table reference(s): {', '.join(disallowed_tables)}")

    # Collect alias names defined at the SELECT level so computed columns don't
    # get flagged as invalid references (e.g. SELECT SUM(sales) AS total_sales).
    alias_names = {alias.alias_or_name for alias in parsed.find_all(exp.Alias) if alias.alias_or_name}

    # Only flag column references that are not actual input schema columns AND
    # not aliases defined in this very query.
    column_names = {column.name for column in parsed.find_all(exp.Column) if column.name}
    allowed = set(allowed_columns)

    invalid_columns = sorted(column_names - allowed - alias_names)
    if invalid_columns:
        raise SQLValidationError(f"Invalid column reference(s): {', '.join(invalid_columns)}")
