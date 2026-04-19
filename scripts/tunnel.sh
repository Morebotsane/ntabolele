#!/usr/bin/env bash
set -euo pipefail
# Expose local backend for payment provider callbacks (Mpesa, EcoCash)
# Requires: ngrok installed and authenticated

PORT="${1:-8000}"

if ! command -v ngrok &> /dev/null; then
  echo "❌ ngrok not found."
  echo "   Install: https://ngrok.com/download"
  exit 1
fi

echo "🌐  Starting ngrok tunnel on port $PORT…"
echo ""
echo "  Once running, update your payment provider dashboards with:"
echo "    Mpesa callback:   https://<ngrok-url>/payments/callbacks/mpesa"
echo "    EcoCash callback: https://<ngrok-url>/payments/callbacks/ecocash"
echo ""

ngrok http "$PORT"
