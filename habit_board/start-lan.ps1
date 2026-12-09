$ErrorActionPreference = 'Stop'
$physical = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
$addresses = @(Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred | Where-Object {
    $_.InterfaceIndex -in $physical.ifIndex -and
    $_.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)'
})
if ($addresses.Count -ne 1) {
    throw 'Choose your home network address explicitly: python -B habit_board/serve.py --lan ADDRESS/PREFIX'
}
$lan = '{0}/{1}' -f $addresses[0].IPAddress, $addresses[0].PrefixLength
python -B (Join-Path $PSScriptRoot 'serve.py') --lan $lan
exit $LASTEXITCODE
