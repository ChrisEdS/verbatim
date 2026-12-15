#!/bin/bash
# =======================================================
# CallSummarizer – Nativer macOS Desktop Starter
# =======================================================
cd "$(dirname "$0")"
echo "---------------------------------------------------"
echo " Starte CallSummarizer..."
echo " Ordner: $(pwd)"
echo "---------------------------------------------------"

PORT=8081
DIST_DIR="$(pwd)/dist"

# Prüfe, ob Server bereits auf Port 8081 antwortet
if lsof -Pi :$PORT -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo "Server läuft bereits auf Port $PORT."
    URL="http://localhost:$PORT"
elif command -v python3 &>/dev/null; then
    echo "Starte lokalen Web-Server auf Port $PORT..."
    python3 -m http.server $PORT --directory "$DIST_DIR" >/dev/null 2>&1 &
    SERVER_PID=$!
    sleep 1
    URL="http://localhost:$PORT"
else
    URL="file://$DIST_DIR/index.html"
fi

cleanup() {
    if [ -n "$SERVER_PID" ]; then
        kill "$SERVER_PID" 2>/dev/null
    fi
}
trap cleanup EXIT INT TERM

# Öffne im Standalone Desktop-App-Fenster
if [ -d "/Applications/Google Chrome.app" ]; then
    echo "Öffne CallSummarizer im Desktop-App-Fenstermodus (Chrome)..."
    open -a "Google Chrome" --args --app="$URL"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
    echo "Öffne CallSummarizer im Desktop-App-Fenstermodus (Edge)..."
    open -a "Microsoft Edge" --args --app="$URL"
elif [ -d "/Applications/Brave Browser.app" ]; then
    echo "Öffne CallSummarizer im Desktop-App-Fenstermodus (Brave)..."
    open -a "Brave Browser" --args --app="$URL"
else
    echo "Öffne CallSummarizer im Standard-Browser..."
    open "$URL"
fi

echo "---------------------------------------------------"
echo "✓ CallSummarizer Desktop läuft!"
echo "  Adresse: $URL"
echo "  Tipp: Du kannst dieses Terminal-Fenster minimieren."
echo "  (Schließen oder Ctrl+C beendet den Hintergrund-Server)"
echo "---------------------------------------------------"

if [ -n "$SERVER_PID" ]; then
    wait $SERVER_PID
fi
