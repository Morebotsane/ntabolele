#!/usr/bin/env bash
set -euo pipefail

BOLD='\033[1m'
GREEN='\033[0;32m'
NAVY='\033[0;34m'
RESET='\033[0m'

echo ""
echo -e "${NAVY}${BOLD}🚖  Ntabolele — Lesotho Taxi Marketplace${RESET}"
echo -e "${NAVY}────────────────────────────────────────${RESET}"
echo ""

# Ensure .env exists
if [ ! -f .env ]; then
  echo -e "  📋 Creating .env from .env.example…"
  cp .env.example .env
  echo -e "  ⚠️  Edit .env and set real values before going to production."
  echo ""
fi

# Ensure Docker is running
if ! docker info > /dev/null 2>&1; then
  echo "  ❌ Docker is not running. Please start Docker first."
  exit 1
fi

echo -e "  🏗️  Building and starting containers…"
docker compose up --build -d

echo ""
echo -e "${GREEN}${BOLD}✅  All services started!${RESET}"
echo ""
echo -e "  Frontend:    ${BOLD}http://localhost:5173${RESET}"
echo -e "  API Docs:    ${BOLD}http://localhost:8000/docs${RESET}"
echo -e "  API Health:  ${BOLD}http://localhost:8000/health${RESET}"
echo -e "  Nginx:       ${BOLD}http://localhost:80${RESET}"
echo ""
echo -e "  Seed DB:     ${BOLD}./scripts/seed.sh${RESET}"
echo -e "  View logs:   ${BOLD}./scripts/logs.sh${RESET}"
echo ""
