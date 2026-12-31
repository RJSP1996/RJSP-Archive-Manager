# Acquires open-source Windows x64 compression engines & DLLs when not already pre-bundled
# inside desktop\codecs\. Never fails the build if offline.
$ErrorActionPreference = "Continue"
$CodecsDir = Join-Path (Split-Path -Parent $PSScriptRoot) "codecs"
New-Item -ItemType Directory -Force -Path $CodecsDir | Out-Null

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Test-EngineReady([string[]]$Files) {
  foreach ($f in $Files) {
    if (-not (Test-Path (Join-Path $CodecsDir $f))) { return $false }
  }
  return $true
}

$TempDir = Join-Path $env:TEMP "rjsp_codecs_bootstrap"
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null

try {
  # 1. 7-Zip 26.07 (Full 7z.exe/7z.dll + Standalone 7za.exe/7za.dll/7zxa.dll)
  if (Test-EngineReady @("7z.exe", "7z.dll", "7za.exe", "7za.dll", "7zxa.dll")) {
    Write-Host "  [codecs] 7-Zip 26.07 binaries already bundled." -ForegroundColor Green
  } else {
    Write-Host "  [codecs] Downloading 7-Zip 26.07 x64..." -ForegroundColor Gray
    $SevenZr = Join-Path $TempDir "7zr.exe"
    $FullPkg = Join-Path $TempDir "7z2607-x64.exe"
    $ExtraPkg = Join-Path $TempDir "7z2607-extra.7z"
    Invoke-WebRequest -Uri "https://github.com/ip7z/7zip/releases/download/26.07/7zr.exe" -OutFile $SevenZr -UseBasicParsing -TimeoutSec 25
    Invoke-WebRequest -Uri "https://github.com/ip7z/7zip/releases/download/26.07/7z2607-x64.exe" -OutFile $FullPkg -UseBasicParsing -TimeoutSec 35
    Invoke-WebRequest -Uri "https://github.com/ip7z/7zip/releases/download/26.07/7z2607-extra.7z" -OutFile $ExtraPkg -UseBasicParsing -TimeoutSec 35
    & $SevenZr x $FullPkg -o"$TempDir\7z-full" -y | Out-Null
    & $SevenZr x $ExtraPkg -o"$TempDir\7z-extra" -y | Out-Null
    foreach ($fn in @("7z.exe", "7z.dll")) {
      $src = Join-Path "$TempDir\7z-full" $fn
      if (Test-Path $src) { Copy-Item $src (Join-Path $CodecsDir $fn) -Force }
    }
    foreach ($fn in @("7za.exe", "7za.dll", "7zxa.dll")) {
      $src = Join-Path "$TempDir\7z-extra\x64" $fn
      if (Test-Path $src) { Copy-Item $src (Join-Path $CodecsDir $fn) -Force }
    }
    Write-Host "  [codecs] Staged 7-Zip 26.07 binaries." -ForegroundColor Green
  }

  # 2. Zstandard v1.6.0
  if (Test-EngineReady @("zstd.exe", "libzstd.dll")) {
    Write-Host "  [codecs] Zstandard v1.6.0 already bundled." -ForegroundColor Green
  } else {
    Write-Host "  [codecs] Downloading Zstandard v1.6.0 win64..." -ForegroundColor Gray
    $ZipPath = Join-Path $TempDir "zstd.zip"
    Invoke-WebRequest -Uri "https://github.com/meta/zstd/releases/download/v1.6.0/zstd-v1.6.0-win64.zip" -OutFile $ZipPath -UseBasicParsing -TimeoutSec 35
    Expand-Archive -Path $ZipPath -DestinationPath "$TempDir\zstd" -Force
    Get-ChildItem "$TempDir\zstd" -Recurse -File | Where-Object { $_.Name -in @("zstd.exe", "libzstd.dll") } | ForEach-Object {
      Copy-Item $_.FullName (Join-Path $CodecsDir $_.Name) -Force
    }
  }

  # 3. LZ4 v1.12.0
  if (Test-EngineReady @("lz4.exe")) {
    Write-Host "  [codecs] LZ4 v1.12.0 already bundled." -ForegroundColor Green
  } else {
    Write-Host "  [codecs] Downloading LZ4 v1.12.0 win64..." -ForegroundColor Gray
    $ZipPath = Join-Path $TempDir "lz4.zip"
    Invoke-WebRequest -Uri "https://github.com/lz4/lz4/releases/download/v1.12.0/lz4_win64_v1_12_0.zip" -OutFile $ZipPath -UseBasicParsing -TimeoutSec 30
    Expand-Archive -Path $ZipPath -DestinationPath "$TempDir\lz4" -Force
    Get-ChildItem "$TempDir\lz4" -Recurse -File | Where-Object { $_.Name -eq "lz4.exe" } | ForEach-Object {
      Copy-Item $_.FullName (Join-Path $CodecsDir $_.Name) -Force
    }
  }

  # 4. XZ Utils v5.8.5
  if (Test-EngineReady @("xz.exe", "liblzma.dll")) {
    Write-Host "  [codecs] XZ Utils v5.8.5 already bundled." -ForegroundColor Green
  } else {
    Write-Host "  [codecs] Downloading XZ Utils v5.8.5 win64..." -ForegroundColor Gray
    $ZipPath = Join-Path $TempDir "xz.zip"
    Invoke-WebRequest -Uri "https://github.com/tukaani-project/xz/releases/download/v5.8.5/xz-5.8.5-windows.zip" -OutFile $ZipPath -UseBasicParsing -TimeoutSec 35
    Expand-Archive -Path $ZipPath -DestinationPath "$TempDir\xz" -Force
    Get-ChildItem "$TempDir\xz" -Recurse -File | Where-Object { $_.DirectoryName -like "*bin_x86-64*" -and $_.Name -in @("xz.exe", "liblzma.dll") } | ForEach-Object {
      Copy-Item $_.FullName (Join-Path $CodecsDir $_.Name) -Force
    }
  }

  # 5. Google Brotli v1.2.1 (static x64)
  if (Test-EngineReady @("brotli.exe")) {
    Write-Host "  [codecs] Google Brotli v1.2.1 already bundled." -ForegroundColor Green
  } else {
    Write-Host "  [codecs] Downloading Google Brotli v1.2.1 win64 static..." -ForegroundColor Gray
    $ZipPath = Join-Path $TempDir "brotli.zip"
    Invoke-WebRequest -Uri "https://github.com/google/brotli/releases/download/v1.2.1/brotli-x64-windows-static.zip" -OutFile $ZipPath -UseBasicParsing -TimeoutSec 30
    Expand-Archive -Path $ZipPath -DestinationPath "$TempDir\brotli" -Force
    Get-ChildItem "$TempDir\brotli" -Recurse -File | Where-Object { $_.Name -eq "brotli.exe" } | ForEach-Object {
      Copy-Item $_.FullName (Join-Path $CodecsDir $_.Name) -Force
    }
  }
} catch {
  Write-Host "  [codecs] Offline or blocked download - continuing with currently staged engines in desktop\codecs\." -ForegroundColor Yellow
} finally {
  Remove-Item $TempDir -Recurse -Force -ErrorAction SilentlyContinue
}
exit 0
