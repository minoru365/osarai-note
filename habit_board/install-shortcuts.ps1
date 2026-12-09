# Create (or update) the shortcuts for the host PC:
#  - Startup folder: run the board hidden at logon.
#  - Desktop "きょうの予定ボード": open the board in this PC's browser without a terminal.
# Remove either shortcut to undo.
$ErrorActionPreference = 'Stop'
$shell = New-Object -ComObject WScript.Shell
$conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
$powershell = '--headless powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "{0}"'
$targets = @(
    @{ Path = Join-Path ([Environment]::GetFolderPath('Startup')) 'きょうの予定ボード（常駐）.lnk'; Script = 'start-lan.ps1'; Extra = ' -Background' },
    @{ Path = Join-Path ([Environment]::GetFolderPath('Desktop')) 'きょうの予定ボード.lnk'; Script = 'open-board.ps1'; Extra = '' }
)
foreach ($target in $targets) {
    $link = $shell.CreateShortcut($target.Path)
    $link.TargetPath = $conhost
    $link.Arguments = ($powershell -f (Join-Path $PSScriptRoot $target.Script)) + $target.Extra
    $link.WorkingDirectory = $PSScriptRoot
    $link.IconLocation = (Join-Path $env:SystemRoot 'System32\shell32.dll') + ',167'
    $link.Save()
    $target.Path
}
