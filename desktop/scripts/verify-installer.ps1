param(
  [string]$Version = "1.1.0"
)

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$ReleaseDir = Join-Path $Root "release"

if (-not (Test-Path $ReleaseDir)) {
  Write-Host "[verify] No release\ folder found." -ForegroundColor Red
  exit 1
}

$Exes = Get-ChildItem -Path $ReleaseDir -Filter "*.exe" -File
if ($Exes.Count -eq 0) {
  Write-Host "[verify] No .exe installer found in $ReleaseDir" -ForegroundColor Red
  exit 1
}

Write-Host "`n[verify] Generated Windows Executables (v$Version):" -ForegroundColor Cyan
foreach ($f in $Exes) {
  $mb = [Math]::Round($f.Length / 1MB, 2)
  $hash = (Get-FileHash -Path $f.FullName -Algorithm SHA256).Hash
  Write-Host ("  • {0} ({1} MB)" -f $f.Name, $mb) -ForegroundColor White
  Write-Host ("    SHA-256: {0}" -f $hash) -ForegroundColor Gray
}

$Unpacked = Join-Path $ReleaseDir "win-unpacked"
if (Test-Path $Unpacked) {
  $DllCount = (Get-ChildItem -Path $Unpacked -Filter "*.dll" -Recurse -File).Count
  Write-Host ("  • Packaged runtime DLLs inside win-unpacked: {0}" -f $DllCount) -ForegroundColor Green
}
