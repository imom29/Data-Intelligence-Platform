#!/usr/bin/env bash
# Start the FastAPI backend.
# Usage: ./run-backend.sh
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/backend"

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "Created backend/.env from .env.example — fill in OPENAI_API_KEY before querying."
fi

PYTHON_BIN="$SCRIPT_DIR/.venv/bin/python"
if [ ! -x "$PYTHON_BIN" ]; then
  PYTHON_BIN="python3"
fi

exec "$PYTHON_BIN" -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
