Option Explicit
Dim fso, shell, env, toolsDir, nodeExe, daemonJs, exitCode
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

toolsDir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = toolsDir

nodeExe = "E:\ProgramFile\nodejs\node.exe"
If Not fso.FileExists(nodeExe) Then nodeExe = "node.exe"
daemonJs = fso.BuildPath(toolsDir, "flow-bridge-daemon.cjs")

Set env = shell.Environment("PROCESS")
env("FLOW_BRIDGE_PORT") = "8765"
env("FLOW_CORPUS_PATH") = toolsDir & "\FilmOS\Docs\superpowers\research\corpus\corpus.jsonl"

exitCode = shell.Run("""" & nodeExe & """ """ & daemonJs & """", 0, True)
WScript.Quit exitCode
