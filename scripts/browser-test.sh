#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-8080}"
PORT="$PORT" node "$ROOT/scripts/serve.mjs" >"$ROOT/.build/browser-server.log" 2>&1 &
SERVER_PID=$!
cleanup() { kill "$SERVER_PID" 2>/dev/null || true; wait "$SERVER_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM
for _ in $(seq 1 100); do
  if node -e "fetch('http://127.0.0.1:$PORT/site/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then break; fi
  sleep 0.1
done
for browser in chromium firefox webkit; do
  BROWSER="$browser" BASE_URL="http://127.0.0.1:$PORT" node "$ROOT/test/browser.mjs"
done
