@echo off
title CallSummarizer Desktop
cd /d "%~dp0"
echo ===================================================
echo  Starte CallSummarizer Desktop...
echo ===================================================

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app="%~dp0dist\index.html"
) else if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app="%~dp0dist\index.html"
) else (
    start "" "%~dp0dist\index.html"
)
