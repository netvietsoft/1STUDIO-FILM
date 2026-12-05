<#
.SYNOPSIS
  Install 1STUDIO Watchdog Daemon as a 100% silent Windows Auto-Start service (wscript.exe SW_HIDE via Task Scheduler).
  Zero visible console window, zero UAC elevation required; restarts automatically on logon and recovers tasks after power loss or freeze.
#>
param(
  [switch]$StartNow
)

$ErrorActionPreference = 'Stop'
$DaemonDir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$WscriptExe = 'C:\Windows\System32\wscript.exe'
$HiddenVbs  = Join-Path $DaemonDir 'watchdog-daemon-hidden.vbs'
$TaskName   = '1StudioWatchdogDaemon'
$LogDir     = Join-Path $DaemonDir 'state\logs'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

# Ensure hidden VBS wrapper exists (runs node.exe with SW_HIDE=0 and waits for auto-restart supervision)
@"
Option Explicit
Dim shell, env, exitCode
Set shell = CreateObject("WScript.Shell")
shell.CurrentDirectory = "$DaemonDir"
Set env = shell.Environment("PROCESS")
env("DO_NOT_TRACK") = "1"
env("MOBILEMCP_DISABLE_TELEMETRY") = "1"
env("CLAUDE_MEM_ONLINE_OPTIN") = "false"
env("SUPERPOWERS_DISABLE_TELEMETRY") = "1"
env("OIL_NO_UPDATE_CHECK") = "1"
env("IMPECCABLE_PRO") = "off"
exitCode = shell.Run("""E:\ProgramFile\nodejs\node.exe"" ""$DaemonDir\watchdog-daemon.mjs""", 0, True)
WScript.Quit exitCode
"@ | Set-Content -Path $HiddenVbs -Encoding ASCII

# Stop any previously running visible instance cleanly
Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name = 'wscript.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like '*watchdog-daemon-hidden.vbs*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$oldPid = (Get-NetTCPConnection -LocalPort 4789 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess
if ($oldPid) { Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 400

$Registered = $false
try {
  $Action   = New-ScheduledTaskAction -Execute $WscriptExe -Argument "//B //Nologo `"$HiddenVbs`"" -WorkingDirectory $DaemonDir
  $Trigger  = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
  $Settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -Hidden `
    -RestartCount 999 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit (New-TimeSpan -Days 3650)

  Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Force | Out-Null
  Write-Host "[OK] Registered silent Windows Scheduled Task '$TaskName' (wscript.exe SW_HIDE + AtLogOn + Auto-Restart 1m)."
  $Registered = $true
} catch {
  Write-Warning "Task Scheduler registration skipped ($($_.Exception.Message)); falling back to User Startup Folder..."
}

if (-not $Registered) {
  $StartupDir = [Environment]::GetFolderPath('Startup')
  Copy-Item -Path $HiddenVbs -Destination (Join-Path $StartupDir '1StudioWatchdogDaemon.vbs') -Force
  Write-Host "[OK] Installed silent Startup launcher in Startup folder."
}

if ($StartNow) {
  if ($Registered) {
    Start-ScheduledTask -TaskName $TaskName
  } else {
    Start-Process -FilePath $WscriptExe -ArgumentList "//B //Nologo `"$HiddenVbs`"" -WorkingDirectory $DaemonDir -WindowStyle Hidden
  }
  $ok = $false
  for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Milliseconds 400
    try {
      $health = Invoke-RestMethod -Uri 'http://127.0.0.1:4789/api/v1/health' -TimeoutSec 2
      Write-Host "[OK] Watchdog Daemon live silently at http://127.0.0.1:4789/ (PID $($health.pid), zero console window)"
      $ok = $true
      break
    } catch { }
  }
  if (-not $ok) {
    Write-Warning "Daemon did not respond on 127.0.0.1:4789 within 6s."
  }
}
