#!/bin/bash
# CallSummarizer – macOS Starter (Vite + Gemini CLI bridge)
cd "$(dirname "$0")"

PORT=3000
URL="http://127.0.0.1:${PORT}/"

echo "---------------------------------------------------"
echo " Starte CallSummarizer (npm run dev)…"
echo " Ordner: $(pwd)"
echo " Gemini CLI Bridge: ${URL}api/gemini"
echo "---------------------------------------------------"

if ! command -v npm &>/dev/null; then
  echo "npm nicht gefunden. Bitte Node.js installieren."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Installiere Abhängigkeiten…"
  npm install || exit 1
fi

cleanup() {
  if [ -n "$DEV_PID" ]; then
    kill "$DEV_PID" 2>/dev/null
  fi
}
trap cleanup EXIT INT TERM

npm run dev -- --port "$PORT" --strictPort &
DEV_PID=$!

READY=0
for i in {1..30}; do
  if curl -sf "$URL" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 0.5
done

if [ "$READY" != "1" ]; then
  echo "WARNUNG: Vite-Dev-Server auf ${URL} antwortet nicht."
  echo "Bitte nicht auf statisches dist/ ausweichen — ohne npm run dev fehlt die Gemini-CLI-Bridge."
fi

if [ -d "/Applications/Google Chrome.app" ]; then
  open -a "Google Chrome" --args --app="$URL"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -a "Microsoft Edge" --args --app="$URL"
else
  open "$URL"
fi

echo "✓ CallSummarizer läuft auf $URL"
echo "  Terminal offen lassen (Ctrl+C beendet den Dev-Server)."

wait $DEV_PID