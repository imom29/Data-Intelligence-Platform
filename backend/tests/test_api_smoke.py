from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services.ai_service import ai_service


def test_health() -> None:
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_upload_list_and_query_flow(monkeypatch) -> None:
    def fake_generate_sql(table_name: str, schema, sample_rows, user_query: str) -> str:
        assert table_name.startswith("dataset_")
        return f"SELECT region, SUM(sales) AS total_sales FROM {table_name} GROUP BY region ORDER BY total_sales DESC"

    def fake_generate_insight(user_query: str, rows) -> str:
        return "South has higher total sales than North."

    monkeypatch.setattr(ai_service, "generate_sql", fake_generate_sql)
    monkeypatch.setattr(ai_service, "correct_sql", lambda table_name, schema, invalid_sql, validation_error: fake_generate_sql(table_name, schema, [], ""))
    monkeypatch.setattr(ai_service, "generate_insight", fake_generate_insight)

    with TestClient(app) as client:
        upload_response = client.post(
            "/api/upload",
            files={
                "file": (
                    "sales.csv",
                    "region,sales\nNorth,10\nSouth,20\nSouth,5\n",
                    "text/csv",
                )
            },
        )

        assert upload_response.status_code == 200
        payload = upload_response.json()
        dataset_id = payload["dataset_id"]
        assert payload["row_count"] == 3

        datasets_response = client.get("/api/datasets")
        assert datasets_response.status_code == 200
        datasets = datasets_response.json()
        assert any(item["id"] == dataset_id for item in datasets)

        query_response = client.post(
            "/api/query",
            json={
                "dataset_id": dataset_id,
                "query": "Show total sales by region",
            },
        )

    assert query_response.status_code == 200, query_response.json()
    query_payload = query_response.json()
    assert query_payload["status"] == "success"
    assert "SELECT region" in query_payload["sql"]
    assert query_payload["insight"]
    assert query_payload["row_count"] > 0
