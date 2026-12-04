@echo off
echo [NextAI Agent 6 - TESTER] Dang ghep noi va ket noi ADB voi SAMSUNG A50 (192.168.1.2)...
adb pair 192.168.1.2:28721 741742
adb connect 192.168.1.2:35977
adb devices -l
