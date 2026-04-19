#!/usr/bin/env bash
# Usage:
#   ./scripts/logs.sh            — tail all services
#   ./scripts/logs.sh backend    — tail backend only
#   ./scripts/logs.sh frontend   — tail frontend only
#   ./scripts/logs.sh postgres   — tail postgres only

SERVICE="${1:-}"

if [ -n "$SERVICE" ]; then
  echo "📜  Tailing logs for: $SERVICE"
  docker compose logs -f "$SERVICE"
else
  echo "📜  Tailing all service logs (Ctrl+C to stop)…"
  docker compose logs -f
fi
