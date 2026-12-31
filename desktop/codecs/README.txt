RJSP Archive Manager v1.5.0 — Pre-Bundled Compression Engines & DLLs
====================================================================

This folder ships with official open-source Windows x64 compression engines
so electron-builder automatically bundles them inside the final installed
Windows application (no extra downloads needed for codecs):

  1. 7-Zip 26.07 (Full + Standalone) — LGPL-2.1 + unRAR extraction restriction
     - 7z.exe, 7z.dll, 7za.exe, 7za.dll, 7zxa.dll
     - Formats: RAR, RAR5, 7Z, ZIP, TAR, GZ, BZ2, XZ, WIM, CAB, ISO, ARJ,
       LZH, LZMA, CPIO, RPM, DEB, XAR, DMG, UDF, VHD, VHDX, QCOW2, Z

  2. Zstandard (zstd) 1.6.0 — BSD-3-Clause
     - zstd.exe, libzstd.dll

  3. LZ4 1.12.0 — BSD-2-Clause
     - lz4.exe

  4. XZ Utils / LZMA 5.8.5 — 0BSD / Public Domain / GPL
     - xz.exe, liblzma.dll

  5. Google Brotli 1.2.1 (static x64, zero VCRUNTIME dependency) — MIT
     - brotli.exe

Exact checksums are stored in CODECS-MANIFEST.json, and upstream license texts
are stored in licenses\.

Optional: If you hold a license to redistribute proprietary UnRAR64.dll
(from rarlab.com), drop it into this folder before running build-windows.bat.

Electron's own Chromium/Windows runtime DLLs (ffmpeg.dll, d3dcompiler_47.dll,
libEGL.dll, libGLESv2.dll, vk_swiftshader.dll, icudtl.dat, etc.) are
automatically fetched and bundled by electron-builder during build-windows.bat.
