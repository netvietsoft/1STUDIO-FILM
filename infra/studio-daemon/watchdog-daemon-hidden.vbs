Option Explicit
Dim shell, env, exitCode
Set shell = CreateObject("WScript.Shell")
shell.CurrentDirectory = "E:\1studio\infra\studio-daemon"
Set env = shell.Environment("PROCESS")
env("DO_NOT_TRACK") = "1"
env("MOBILEMCP_DISABLE_TELEMETRY") = "1"
env("CLAUDE_MEM_ONLINE_OPTIN") = "false"
env("SUPERPOWERS_DISABLE_TELEMETRY") = "1"
env("OIL_NO_UPDATE_CHECK") = "1"
env("IMPECCABLE_PRO") = "off"
exitCode = shell.Run("""E:\ProgramFile\nodejs\node.exe"" ""E:\1studio\infra\studio-daemon\watchdog-daemon.mjs""", 0, True)
WScript.Quit exitCode
