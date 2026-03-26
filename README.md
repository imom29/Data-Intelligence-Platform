# Apicem — AI-Powered Data Intelligence Platform

Upload a CSV, ask questions in plain English, get SQL + insights + charts. Powered by **OpenAI** and **DuckDB**.

---

## Quick start

### 1. Python environment

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 2. Configure environment

```bash
cp backend/.env.example backend/.env
# Edit backend/.env and fill in OPENAI_API_KEY
```

### 3. Run backend

```bash
./run-backend.sh       # http://localhost:8000
# Interactive API docs available at http://localhost:8000/docs
```

### 4. Run frontend

```bash
cd frontend && npm install
./run-frontend.sh      # http://localhost:5173
```

---

## Architecture

```
React + TypeScript (Vite)
        │
        ▼
FastAPI (Python)
        │
        ├─► OpenAI API   (SQL generation + insight)
        ├─► sqlglot      (AST validation + alias-aware column checking)
        ├─► DuckDB       (on-disk, query execution + CSV ingestion)
        └─► SQLite       (dataset registry + query logs)
```

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/upload` | Upload & ingest CSV |
| `GET` | `/api/datasets` | List datasets |
| `POST` | `/api/query` | Natural language → SQL → results |
| `GET` | `/api/query/{id}` | Retrieve previous result |
| `GET` | `/api/logs` | Query execution logs |
| `GET` | `/health` | Health check |

## Running tests

```bash
cd backend
python -m pytest -q
```

## Project structure

```
apicem/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app + all endpoints
│   │   ├── config.py        # Pydantic settings
│   │   ├── database.py      # DuckDB + SQLite helpers
│   │   ├── models.py        # Pydantic request/response models
│   │   └── services/
│   │       ├── ai_service.py      # OpenAI SQL + insight generation
│   │       ├── duckdb_service.py  # CSV ingestion + query execution
│   │       ├── sql_validator.py   # sqlglot AST validation
│   │       └── chart_service.py   # Chart type inference
│   ├── tests/
│   │   └── test_api_smoke.py
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── api/client.ts
│   │   ├── components/      # 9 UI components
│   │   └── types/index.ts
│   ├── package.json
│   └── .env.example
├── run-backend.sh
├── run-frontend.sh
└── PRD.md
```
