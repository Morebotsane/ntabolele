#!/usr/bin/env bash
set -euo pipefail

echo ""
echo "🌱  Seeding Ntabolele database…"
echo ""

# Wait for backend to be healthy
echo "  ⏳ Waiting for backend…"
for i in {1..20}; do
  if docker compose exec -T backend curl -sf http://localhost:8000/health > /dev/null 2>&1; then
    break
  fi
  if [ "$i" -eq 20 ]; then
    echo "  ❌ Backend did not become healthy in time."
    exit 1
  fi
  sleep 2
done

# Check if already seeded
EXISTING=$(docker compose exec -T postgres \
  psql -U taxiswap_user -d taxiswap -tAc \
  "SELECT count(*) FROM users WHERE phone='+26650000001';" 2>/dev/null || echo "0")

if [ "${EXISTING}" -gt "0" ] 2>/dev/null; then
  echo "  ℹ️  Database already seeded. Use --force to re-seed."
  if [ "${1:-}" != "--force" ]; then
    exit 0
  fi
  echo "  🔄 Force re-seeding…"
fi

docker compose exec -T backend python seed_data.py

echo ""
echo "✅  Seed complete!"
