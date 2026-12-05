@echo off
cd /d "E:\1studio\infra\studio-daemon"
set DO_NOT_TRACK=1
set MOBILEMCP_DISABLE_TELEMETRY=1
set CLAUDE_MEM_ONLINE_OPTIN=false
set SUPERPOWERS_DISABLE_TELEMETRY=1
set OIL_NO_UPDATE_CHECK=1
set IMPECCABLE_PRO=off
"E:\ProgramFile\nodejs\node.exe" "E:\1studio\infra\studio-daemon\watchdog-daemon.mjs" >> "E:\1studio\infra\studio-daemon\state\logs\watchdog.log" 2>&1
