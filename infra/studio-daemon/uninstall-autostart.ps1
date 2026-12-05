$ErrorActionPreference = 'SilentlyContinue'
$TaskName = '1StudioWatchdogDaemon'
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
$StartupVbs = Join-Path ([Environment]::GetFolderPath('Startup')) '1StudioWatchdogDaemon.vbs'
if (Test-Path $StartupVbs) { Remove-Item $StartupVbs -Force }

$LockFile = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'state\daemon.lock'
if (Test-Path $LockFile) {
  $lock = Get-Content $LockFile -Raw | ConvertFrom-Json
  if ($lock.pid) { Stop-Process -Id $lock.pid -Force }
  Remove-Item $LockFile -Force
}
Write-Host "[OK] Uninstalled 1STUDIO Watchdog Auto-Start and stopped running daemon."
