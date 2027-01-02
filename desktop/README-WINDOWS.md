# RJSP Archive Manager v1.7.0 — Windows Desktop Build Kit

**Author:** RJSP (Rodney Jan S. Parian)  
**Version:** `1.7.0`  
**App ID:** `com.rjsp.archivemanager`  
**Shared Architecture:** ONE UI, ONE design system, ONE engine (`dist/`), running identically in the Web Preview and the standalone native Windows Electron `.exe`.

## Pre-Bundled Compression Engines (`desktop\codecs\`)

This Build Kit ships with **11 official open-source Windows x64 compression engine binaries & DLLs** already unpacked inside `desktop\codecs\`:

- **7-Zip 26.07** (`7z.exe`, `7z.dll`, `7za.exe`, `7za.dll`, `7zxa.dll`) — RAR, RAR5 (read/extract), 7Z, ZIP, TAR, GZ, BZ2, XZ, WIM, CAB, ISO, ARJ, LZH, LZMA, CPIO, RPM, DEB, XAR, DMG, UDF, VHD, VHDX, QCOW2, Z
- **Zstandard 1.6.0** (`zstd.exe`, `libzstd.dll`)
- **LZ4 1.12.0** (`lz4.exe`)
- **XZ Utils 5.8.5** (`xz.exe`, `liblzma.dll`)
- **Google Brotli 1.2.1** (`brotli.exe`, static x64 — zero VCRUNTIME dependency)

Checksums are in `desktop\codecs\CODECS-MANIFEST.json` and license texts are in `desktop\codecs\licenses\`.

## What Else Is Included in the Build Kit ZIP
- `src/`, `index.html`, `package.json`, `tsconfig.json`, `vite.config.ts`, `metadata.json` — Complete source code.
- `dist/` — Pre-compiled production frontend (ready to package immediately without recompiling!).
- `desktop/main.cjs` & `desktop/nativeEngine.cjs` — Native frameless Windows window, standalone compact operation window (for context menu compression & extraction without opening the full program window), CPU priority and multi-core thread tuning (leaving system responsive), adaptive monitor/DPI/multi-monitor sizing, bounds clamping, single-instance lock, real Windows drive browsing, and bundled 7z/zstd/xz/lz4/brotli IPC backend.
- `desktop/preload.cjs` — Context-isolated, sandboxed bridge (`window.rjspDesktop`).
- `desktop/assets/icon.ico` — Multi-resolution Windows icon (16–256 px) embedded in the `.exe`, installer, taskbar, title bar, and shortcuts.
- `desktop/electron-builder.yml` — NSIS installer + Portable `.exe` configuration with separate filenames and file associations.
- `desktop/nsis/installer.nsh` & `desktop/reg/` — Explorer right-click context menu registration templates.
- `desktop/build-windows.bat` & `desktop/build-windows.ps1` — Fixed builders that always keep the window open (`pause`), write `build-windows.log`, auto-locate the extracted Build Kit folder, and verify pre-bundled engines.
- `desktop/scripts/fetch-codecs.ps1` & `desktop/scripts/verify-installer.ps1` — Codec recovery (using current GitHub release URLs) and SHA-256 / DLL count verification.

## Quick Start (3 Steps on Windows 10 / 11)
1. Extract `RJSP-Archive-Manager-Build-Kit-v1.7.0.zip`.
2. Double-click `desktop\build-windows.bat` (or run `powershell -ExecutionPolicy Bypass -File desktop\build-windows.ps1`).
3. Collect both executables from `release\`:
   - `RJSP-Archive-Manager-Setup-1.7.0.exe` (NSIS Installer)
   - `RJSP-Archive-Manager-Portable-1.7.0.exe` (Portable EXE)

## Note on Proprietary RAR Libraries
This Build Kit does not redistribute proprietary `UnRAR64.dll` (licensed users may drop it into `desktop\codecs\` before building). RAR and RAR5 reading/extraction is already supported via 7-Zip `7z.dll`.
