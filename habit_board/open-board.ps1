# Open the board on the host PC. Starts the hidden server if needed and registers this PC's
# default browser with the single-use secret that only this Windows user can read.
$ErrorActionPreference = 'Stop'
[System.Net.WebRequest]::DefaultWebProxy = $null  # never send the LAN check through a system proxy
$folder = Join-Path $env:LOCALAPPDATA 'StudySupport-Habits'
$launchFile = Join-Path $folder 'launch.json'

function Test-Board($url) {
    try { (Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { $false }
}

try {
    $launch = if (Test-Path $launchFile) { Get-Content $launchFile -Raw -Encoding UTF8 | ConvertFrom-Json }
    if (-not $launch -or -not (Test-Board $launch.url)) {
        $started = Get-Date
        Start-Process conhost.exe -ArgumentList '--headless', 'powershell.exe', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned',
            '-File', ('"{0}"' -f (Join-Path $PSScriptRoot 'start-lan.ps1')), '-Background'
        $deadline = $started.AddMinutes(2)
        do {
            Start-Sleep -Milliseconds 500
            $launch = $null
            if ((Test-Path $launchFile) -and (Get-Item $launchFile).LastWriteTime -ge $started) {
                $launch = Get-Content $launchFile -Raw -Encoding UTF8 | ConvertFrom-Json
            }
            $ready = $launch -and (Test-Board $launch.url)
        } until ($ready -or (Get-Date) -gt $deadline)
        if (-not $ready) { throw 'The board did not start.' }
    }
    # The fragment is not sent to the server; the page removes it right after reading it.
    Start-Process ('{0}#launch={1}' -f $launch.url, $launch.secret)
} catch {
    $message = "Could not open the board.`n$_`n`nLog: $(Join-Path $folder 'board-error.log')"
    (New-Object -ComObject WScript.Shell).Popup($message, 0, 'Habit board', 16) | Out-Null
    exit 1
}
