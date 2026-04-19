#!/usr/bin/env bash
set -euo pipefail

BOLD='\033[1m'
RED='\033[0;31m'
RESET='\033[0m'

echo ""
echo -e "${RED}${BOLD}⚠️   DATABASE RESET — ALL DATA WILL BE DELETED${RESET}"
echo ""
read -p "  Type 'yes' to confirm: " confirm
echo ""

if [ "$confirm" != "yes" ]; then
  echo "  Aborted."
  exit 0
fi

echo "  🗑️  Dropping public schema…"
docker compose exec -T postgres \
  psql -U taxiswap_user -d taxiswap -c \
  "DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO taxiswap_user;"

echo "  🔄 Running migrations…"
docker compose exec -T backend alembic upgrade head

echo ""
echo "✅  Database reset complete. Run ./scripts/seed.sh to re-seed."
