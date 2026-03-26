#!/usr/bin/env bash
# Start the Vite dev server.
# Usage: ./run-frontend.sh
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/frontend"

if [ ! -f ".env" ]; then
  cp .env.example .env
fi

exec npm run dev
