@echo off
title AI Film Studio Server & CMS
cd /d "%~dp0"
echo ===================================================
echo   🎬 AI FILM STUDIO — CMS & WORKFLOW CONTROLLER
echo ===================================================
echo.
echo [1/2] Dang khoi dong Studio Server tai http://127.0.0.1:8765 ...
start "" http://127.0.0.1:8765/
echo [2/2] Chay server nen (Nhan Ctrl+C de dung)...
node server\index.js
pause
