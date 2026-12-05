@echo off
chcp 65001 >nul
title Cai dat Flow Bridge cho Claude Desktop
echo.
echo  ================================================
echo   CAI DAT FLOW BRIDGE - Claude Desktop ^> Flow
echo  ================================================
echo.

REM Kiem tra Node
where node >nul 2>nul
if errorlevel 1 (
  echo  [X] May chua cai Node.js - tai tai: https://nodejs.org
  echo      Hoac dung cach de hon: double-click file flow-bridge.mcpb
  pause
  exit /b 1
)

REM Ghi/merge config bang PowerShell (giu nguyen cac MCP server khac neu co, tu backup)
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$cfg = Join-Path $env:APPDATA 'Claude\claude_desktop_config.json';" ^
  "$dir = Split-Path $cfg; if (-not (Test-Path $dir)) { Write-Host '[X] Chua cai Claude Desktop?'; exit 1 };" ^
  "$bridge = (Resolve-Path (Join-Path '%~dp0' 'flow-bridge.js')).Path;" ^
  "if (Test-Path $cfg) { Copy-Item $cfg \"$cfg.backup\" -Force; $json = Get-Content $cfg -Raw | ConvertFrom-Json } else { $json = [pscustomobject]@{} };" ^
  "if (-not $json.PSObject.Properties['mcpServers']) { $json | Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{}) };" ^
  "$entry = [pscustomobject]@{ command = 'node'; args = @($bridge) };" ^
  "if ($json.mcpServers.PSObject.Properties['flow-bridge']) { $json.mcpServers.'flow-bridge' = $entry } else { $json.mcpServers | Add-Member -NotePropertyName 'flow-bridge' -NotePropertyValue $entry };" ^
  "$json | ConvertTo-Json -Depth 10 | Out-File $cfg -Encoding utf8;" ^
  "Write-Host ('[OK] Da ghi cau hinh: ' + $cfg)"

if errorlevel 1 (
  echo  [X] Cai dat that bai.
  pause
  exit /b 1
)

echo.
echo  [OK] XONG! Buoc cuoi:
echo    1. THOAT HAN Claude Desktop: chuot phai icon Claude o khay he thong ^> Quit
echo    2. Mo lai Claude Desktop
echo    3. Kiem tra: Settings ^> Developer ^> thay "flow-bridge" dang chay
echo.
echo  Cach dung: chat voi Claude:
echo    "Soan kich ban 5 canh video ve X roi gui sang Flow extension"
echo.
pause
