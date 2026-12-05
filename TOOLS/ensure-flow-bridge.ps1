#Requires -Version 5.1
<#
.SYNOPSIS
  Manage 1STUDIO Chrome Flow Bridge (E:\1studio\TOOLS\ExtentionVideo\bridge\flow-bridge.js) on 127.0.0.1:8765.
  Self-contained via $PSScriptRoot; runs 100% silently in background via wscript.exe (SW_HIDE=0).
#>
param(
  [ValidateSet('start', 'stop', 'status', 'restart', 'logs', 'install-autostart')]
  [string]$Action = 'start',
  [int]$Port = 8765,
  [int]$Tail = 40
)

$ErrorActionPreference = 'Stop'

$ToolsDir   = $PSScriptRoot
$WscriptExe = 'C:\Windows\System32\wscript.exe'
$HiddenVbs  = Join-Path $ToolsDir 'start-flow-bridge-hidden.vbs'
$LogDir     = Join-Path $ToolsDir 'logs'
$OutLog     = Join-Path $LogDir 'flow-bridge.log'
$TaskName   = '1StudioFlowBridge'

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Get-ListeningPid([int]$P) {
  $conn = Get-NetTCPConnection -LocalPort $P -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($conn) { return $conn.OwningProcess }
  return $null
}

function Register-AutoStartTask {
  $act = New-ScheduledTaskAction -Execute $WscriptExe -Argument "//B //Nologo `"$HiddenVbs`"" -WorkingDirectory $ToolsDir
  $trg = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
  $set = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -Hidden `
    -RestartCount 999 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit (New-TimeSpan -Days 3650)
  Register-ScheduledTask -TaskName $TaskName -Action $act -Trigger $trg -Settings $set -Force | Out-Null
  Write-Host "[OK] Registered silent Scheduled Task '$TaskName' ($HiddenVbs | SW_HIDE + AtLogOn + Auto-Restart 1m)."
}

function Stop-FlowBridge {
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Get-CimInstance Win32_Process -Filter "Name = 'wscript.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like '*start-flow-bridge-hidden.vbs*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  $p = Get-ListeningPid $Port
  if ($p) {
    Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
    Write-Host "[STOP] Stopped flow-bridge (PID $p) on port $Port."
  } else {
    Write-Host "[STOP] flow-bridge is not running on port $Port."
  }
}

function Start-FlowBridge {
  $existing = Get-ListeningPid $Port
  if ($existing) {
    Write-Host "[OK] flow-bridge already listening on http://127.0.0.1:$Port (PID $existing)"
    return
  }
  $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  if (-not $task) { Register-AutoStartTask }
  Start-ScheduledTask -TaskName $TaskName
  for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Milliseconds 400
    try {
      $h = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 2
      $lp = Get-ListeningPid $Port
      Write-Host "[OK] flow-bridge live silently at http://127.0.0.1:$Port/health (PID $lp | ok=$($h.ok) | corpus=$($h.corpus.path))"
      return
    } catch {}
  }
  throw "flow-bridge failed to listen on 127.0.0.1:$Port within 6s. Check $OutLog"
}

function Show-Status {
  $p = Get-ListeningPid $Port
  if (-not $p) {
    Write-Host "flow-bridge | STOPPED | http://127.0.0.1:$Port"
    return
  }
  try {
    $h = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 2
    Write-Host "flow-bridge | RUNNING HIDDEN (PID $p) | http://127.0.0.1:$Port | extensionLastPoll=$($h.extensionLastPoll) | lastAck=$($h.lastAck) | corpusWritten=$($h.corpus.writtenThisSession)"
  } catch {
    Write-Host "flow-bridge | RUNNING (PID $p) | http://127.0.0.1:$Port | health=ERR"
  }
}

switch ($Action) {
  'install-autostart' { Stop-FlowBridge; Start-Sleep -Milliseconds 300; Register-AutoStartTask; Start-FlowBridge }
  'start'             { Start-FlowBridge }
  'stop'              { Stop-FlowBridge }
  'restart'           { Stop-FlowBridge; Start-Sleep -Milliseconds 500; Start-FlowBridge }
  'status'            { Show-Status }
  'logs'              {
    if (Test-Path $OutLog) { Write-Host "=== $OutLog ==="; Get-Content $OutLog -Tail $Tail }
    else { Write-Host "No log file yet at $OutLog" }
  }
}
