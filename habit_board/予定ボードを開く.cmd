@echo off
rem Opens the board on this PC. Use install-shortcuts.ps1 for a desktop shortcut without a terminal window.
start "" "%SystemRoot%\System32\conhost.exe" --headless powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0open-board.ps1"
