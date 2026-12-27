$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$binary = Get-Command mongod.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1
if (!$binary) {
 $binary = Get-ChildItem -Path "$env:ProgramFiles\MongoDB\Server\*\bin\mongod.exe" | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (!$binary) { throw "MongoDB Server required" }
$folder = Join-Path $PSScriptRoot '.local\secure'
if (!(Test-Path -LiteralPath $folder)) { New-Item -ItemType Directory -Path $folder -Force | Out-Null }
if ((Get-Item -LiteralPath $folder).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unexpected directory link" }
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls.exe $folder /inheritance:r /grant:r "*${sid}:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Cannot protect MongoDB files" }
New-Item -ItemType Directory -Force -Path "$folder\data" | Out-Null
& $binary --auth --bind_ip 127.0.0.1 --port 27031 --dbpath "$folder\data" --logpath "$folder\mongo.log" --logappend
exit $LASTEXITCODE
