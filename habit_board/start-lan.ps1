param([switch]$Background)
# -Background: no console is visible, so write output to board.log / board-error.log for troubleshooting.
$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'StudySupport-Habits'
$log = Join-Path $folder 'board.log'
$errorLog = Join-Path $folder 'board-error.log'
try {
    # The folder holds the launch secret and device hashes: only this user and SYSTEM may read it.
    New-Item -ItemType Directory -Force $folder | Out-Null
    $user = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    icacls $folder /inheritance:r /grant:r "*${user}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' /C /Q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not restrict access to the board data folder.' }
    # Files only inherit from the folder (do not use /T above: it leaves files with an empty ACL).
    if (Get-ChildItem $folder) {
        icacls (Join-Path $folder '*') /reset /T /C /Q | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Could not reset access on the board data files.' }
    }
    # At logon the home network may not be ready yet, so wait up to two minutes.
    $deadline = (Get-Date).AddMinutes(2)
    while ($true) {
        $physical = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
        $addresses = @(Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred -ErrorAction SilentlyContinue | Where-Object {
            $_.InterfaceIndex -in $physical.ifIndex -and
            $_.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)'
        })
        if ($addresses.Count -eq 1) { break }
        if ($addresses.Count -gt 1 -or (Get-Date) -gt $deadline) {
            throw 'Choose your home network address explicitly: python -B habit_board/serve.py --lan ADDRESS/PREFIX'
        }
        Start-Sleep -Seconds 5
    }
    $lan = '{0}/{1}' -f $addresses[0].IPAddress, $addresses[0].PrefixLength
    $serve = Join-Path $PSScriptRoot 'serve.py'
    if (-not $Background) {
        python -B $serve --lan $lan
        exit $LASTEXITCODE
    }
    # Another copy may already serve (desktop shortcut clicked while this one waited for the network).
    [System.Net.WebRequest]::DefaultWebProxy = $null
    try {
        Invoke-WebRequest ('http://{0}:8714/' -f $addresses[0].IPAddress) -UseBasicParsing -TimeoutSec 2 | Out-Null
        exit 0
    } catch {}
    New-Item -ItemType Directory -Force $folder | Out-Null
    $env:PYTHONUTF8 = '1'
    $process = Start-Process python -ArgumentList '-B', ('"{0}"' -f $serve), '--lan', $lan -NoNewWindow -PassThru -Wait `
        -RedirectStandardOutput $log -RedirectStandardError $errorLog
    exit $process.ExitCode
} catch {
    if ($Background) {
        New-Item -ItemType Directory -Force $folder | Out-Null
        [IO.File]::AppendAllText($errorLog, "$(Get-Date -Format s) $_`r`n")
    }
    throw
}
