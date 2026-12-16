@echo off
title CallSummarizer Desktop
cd /d "%~dp0"
echo ===================================================
echo  Starte CallSummarizer (npm run dev)...
echo ===================================================

where npm >nul 2>&1
if errorlevel 1 (
  echo npm nicht gefunden. Bitte Node.js installieren.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installiere Abhaengigkeiten...
  call npm install || exit /b 1
)

start "" cmd /c "npm run dev"
timeout /t 3 >nul
start "" "http://127.0.0.1:3000/"
echo CallSummarizer sollte unter http://127.0.0.1:3000/ laufen.
echo Dieses Fenster kannst du offen lassen.
pause
