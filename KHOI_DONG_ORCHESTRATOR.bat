@echo off
chcp 65001 >nul
echo ============================================================================
echo [NEXTAI] Khoi dong & Dong bo Orchestrator (Standard V2.1.2 - Software/Game)
echo ============================================================================
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\bootstrap_orchestrator.ps1" %*
pause
