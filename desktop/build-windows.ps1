param(
  [switch]$RebuildWeb
)

$ErrorActionPreference = "Stop"
$AppVersion = "1.6.0"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "========================================================================" -ForegroundColor Yellow
Write-Host " RJSP Archive Manager v$AppVersion - Windows Desktop Build Kit" -ForegroundColor Yellow
Write-Host " Made by RJSP (Rodney Jan S. Parian)" -ForegroundColor Gray
Write-Host "========================================================================" -ForegroundColor Yellow

try {
  # 1. Check Node.js runtime
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    if (Get-Command winget -ErrorAction SilentlyContinue) {
      Write-Host "[1/6] Installing Node.js LTS via winget..." -ForegroundColor Cyan
      winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
      $env:Path = "$env:ProgramFiles\nodejs;$env:Path"
    } else {
      throw "Node.js 20+ LTS is required. Install from https://nodejs.org/ and re-run."
    }
  }
  Write-Host "[1/6] Node.js detected: $(node -v)" -ForegroundColor Green

  # 2. Verify icon assets
  $ico = Join-Path $PSScriptRoot "assets\icon.ico"
  if (-not (Test-Path $ico)) {
    throw "Missing desktop\assets\icon.ico. Re-extract the full Build Kit ZIP."
  }
  Write-Host "[2/6] Verified multi-resolution icon: $ico" -ForegroundColor Green

  # 3. Reuse pre-compiled dist\ or rebuild shared frontend
  $distIndex = Join-Path $Root "dist\index.html"
  if ($RebuildWeb -or -not (Test-Path $distIndex)) {
    Write-Host "[3/6] Installing root dependencies and compiling dist\..." -ForegroundColor Cyan
    npm install --no-audit --no-fund
    npm run build
  } else {
    Write-Host "[3/6] Using pre-compiled production frontend in dist\ (pass -RebuildWeb to rebuild)" -ForegroundColor Green
  }

  # 4. Verify/acquire open-source Windows x64 compression engines & DLLs
  Write-Host "[4/6] Checking bundled compression engines (7-Zip, zstd, LZ4, XZ, Brotli)..." -ForegroundColor Cyan
  & (Join-Path $PSScriptRoot "scripts\fetch-codecs.ps1")

  # 5. Install Electron runtime + Windows Chromium DLLs + electron-builder
  Write-Host "[5/6] Installing Electron runtime, Chromium DLLs & NSIS packager..." -ForegroundColor Cyan
  Set-Location $PSScriptRoot
  npm install --no-audit --no-fund

  # 6. Build NSIS Installer & Portable EXE
  Write-Host "[6/6] Packaging RJSP Archive Manager v$AppVersion Windows executables..." -ForegroundColor Cyan
  npm run dist:all

  # Verify artifacts and print SHA-256
  Set-Location $Root
  & (Join-Path $PSScriptRoot "scripts\verify-installer.ps1") -Version $AppVersion
} catch {
  Write-Host "`n[ERROR] $($_.Exception.Message)" -ForegroundColor Red
  Read-Host "Press Enter to close"
  exit 1
}
