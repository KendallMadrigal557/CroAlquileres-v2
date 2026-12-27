$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$exe = Get-Command mongod.exe -ErrorAction SilentlyContinue
if ($exe) {
    $binary = $exe.Source
} else {
    $binary = Get-ChildItem -Path "$env:ProgramFiles\MongoDB\Server\*\bin\mongod.exe" |
        Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $binary) { throw "MongoDB Server required. See README.md." }
if (Get-NetTCPConnection -LocalPort 27029 -State Listen -ErrorAction SilentlyContinue) {
    throw "TCP 27029 is already in use. Check the running instance first."
}
New-Item -ItemType Directory -Path .local/db -Force | Out-Null
& $binary --dbpath .local/db --bind_ip 127.0.0.1 --port 27029 --logpath .local/mongo.log --logappend
exit $LASTEXITCODE
