from __future__ import annotations

import json

from openai import OpenAI

from ..config import settings


class AIService:
    def __init__(self) -> None:
        self.client = OpenAI(api_key=settings.openai_api_key)

    def _call(self, system_prompt: str, user_prompt: str, max_tokens: int = 500) -> str:
        response = self.client.chat.completions.create(
            model=settings.openai_model,
            temperature=0.0,
            timeout=settings.llm_timeout_seconds,
            max_tokens=max_tokens,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        return (response.choices[0].message.content or "").strip()

    def generate_sql(
        self,
        table_name: str,
        schema: list[dict[str, str]],
        sample_rows: list[dict],
        user_query: str,
    ) -> str:
        schema_text = ", ".join(f"{c['name']} ({c['type']})" for c in schema)
        sample_json = json.dumps(sample_rows[:3], default=str)

        system_prompt = (
            "You are a SQL generation assistant. "
            "Return exactly one of: "
            "(1) a single valid DuckDB SQL SELECT statement, "
            "(2) CLARIFY: <question>, or "
            "(3) CANNOT_ANSWER: <reason>. "
            "Never include markdown."
        )

        user_prompt = f"""
Table name: {table_name}
Columns: {schema_text}
Sample rows (first 3): {sample_json}

Rules:
1. Generate ONLY a single valid DuckDB SQL SELECT statement.
2. Never reference columns or tables not in the schema above.
3. If the query is ambiguous, output: CLARIFY: <question to ask user>
4. If the query cannot be answered with this data, output: CANNOT_ANSWER: <reason>
5. Do not include explanations — output SQL only.

User query: {user_query}
""".strip()
        return self._call(system_prompt, user_prompt)

    def correct_sql(
        self,
        table_name: str,
        schema: list[dict[str, str]],
        invalid_sql: str,
        validation_error: str,
    ) -> str:
        columns = ", ".join(c["name"] for c in schema)
        system_prompt = "You correct invalid SQL for DuckDB. Return only SQL SELECT."
        user_prompt = f"""
Table: {table_name}
Invalid SQL: {invalid_sql}
Validation error: {validation_error}
Available columns only: {columns}
Return only the corrected SQL.
""".strip()
        return self._call(system_prompt, user_prompt)

    def generate_insight(self, user_query: str, rows: list[dict]) -> str:
        system_prompt = "You are a data analyst. Provide 1-2 concise insight sentences based only on results."
        user_prompt = f"""
User query: {user_query}
Top rows: {json.dumps(rows[:10], default=str)}
""".strip()
        return self._call(system_prompt, user_prompt, max_tokens=120)


ai_service = AIService()
