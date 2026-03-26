from __future__ import annotations

from ..models import ChartConfig


def infer_chart_config(rows: list[dict]) -> ChartConfig | None:
    if not rows:
        return None

    keys = list(rows[0].keys())
    if len(keys) == 1:
        return ChartConfig(type="table")

    if len(keys) >= 2:
        x_key = keys[0]
        y_key = keys[1]

        first_y = rows[0].get(y_key)
        if isinstance(first_y, (int, float)):
            if len(rows) <= 12:
                return ChartConfig(type="bar", x=x_key, y=y_key)
            return ChartConfig(type="line", x=x_key, y=y_key)

    return ChartConfig(type="table")
