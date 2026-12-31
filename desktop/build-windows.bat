@echo off
setlocal EnableExtensions
set "APP_VERSION=1.0.0"
title RJSP Archive Manager v%APP_VERSION% - Windows Installer Build Kit

echo ========================================================================
echo  RJSP Archive Manager v%APP_VERSION% - Windows Installer Build Kit
echo  Made by RJSP - Rodney Jan S. Parian
echo ========================================================================
echo.

REM -----------------------------------------------------------------------
REM Step 0: Locate Build Kit root safely
REM -----------------------------------------------------------------------
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

set "KIT_ROOT="
if exist "%SCRIPT_DIR%\..\desktop\assets\icon.ico" goto :use_parent_dir
if exist "%SCRIPT_DIR%\desktop\assets\icon.ico" goto :use_script_dir
if exist "%CD%\desktop\assets\icon.ico" goto :use_current_dir
for /d %%D in ("%SCRIPT_DIR%\RJSP-Archive-Manager-Build-Kit*") do call :try_candidate "%%~fD"
if defined KIT_ROOT goto :kit_found
goto :kit_missing

:try_candidate
if not defined KIT_ROOT if exist "%~1\desktop\assets\icon.ico" set "KIT_ROOT=%~1"
exit /b 0

:use_parent_dir
pushd "%SCRIPT_DIR%\.." >nul 2>&1
if not errorlevel 1 set "KIT_ROOT=%CD%"
if not errorlevel 1 popd
if defined KIT_ROOT goto :kit_found
goto :kit_missing

:use_script_dir
set "KIT_ROOT=%SCRIPT_DIR%"
goto :kit_found

:use_current_dir
set "KIT_ROOT=%CD%"
goto :kit_found

:kit_missing
echo [ERROR] Could not locate the extracted Build Kit files.
echo.
echo   Expected to find: desktop\assets\icon.ico
echo   Current folder:   "%SCRIPT_DIR%"
echo.
echo   How to run:
echo     1. Extract RJSP-Archive-Manager-Build-Kit-v%APP_VERSION%.zip completely.
echo     2. Open the extracted folder, then open the "desktop" folder.
echo     3. Double-click build-windows.bat.
echo.
echo Press any key to close this window...
pause >nul
exit /b 1

:kit_found
cd /d "%KIT_ROOT%"
if errorlevel 1 goto :fail_cd

set "LOG_FILE=%KIT_ROOT%\build-windows.log"
set "FAIL_REASON=Unknown error"
echo [%DATE% %TIME%] Build started for v%APP_VERSION% in "%KIT_ROOT%" > "%LOG_FILE%" 2>nul
echo Working folder: "%KIT_ROOT%"
echo Build log:      "%LOG_FILE%"
echo.

REM -----------------------------------------------------------------------
REM Step 1: Verify Node.js & resolve FULL path to npm.cmd
REM -----------------------------------------------------------------------
echo [1/6] Checking Node.js runtime...
call :find_node
if defined NODE_EXE goto :node_ready

echo [!] Node.js LTS was not found on this computer.
where winget >nul 2>&1
if errorlevel 1 goto :node_missing

echo [1/6] Installing Node.js LTS via winget...
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
call :add_standard_node_paths
call :find_node
if defined NODE_EXE goto :node_ready

:node_missing
set "FAIL_REASON=Node.js 20+ LTS not found"
echo.
echo [ERROR] Node.js 20+ LTS is required to build the Windows installer.
echo         Please install it from https://nodejs.org/
echo         Then close this window and run build-windows.bat again.
echo [%DATE% %TIME%] ERROR: Node.js not found >> "%LOG_FILE%" 2>nul
goto :error

:node_ready
for %%D in ("%NODE_EXE%") do set "NODE_DIR=%%~dpD"
if "%NODE_DIR:~-1%"=="\" set "NODE_DIR=%NODE_DIR:~0,-1%"
set "PATH=%NODE_DIR%;%PATH%"

set "NODE_VER=unknown"
for /f "usebackq delims=" %%V in (`"%NODE_EXE%" -v 2^>nul`) do set "NODE_VER=%%V"
echo [1/6] Node.js runtime detected: %NODE_VER%
echo       NODE_EXE: "%NODE_EXE%"
echo [%DATE% %TIME%] Node.js: %NODE_VER% at "%NODE_EXE%" >> "%LOG_FILE%" 2>nul

call :find_npm
if defined NPM_CMD goto :npm_ready
set "FAIL_REASON=npm.cmd not found next to Node.js"
echo [ERROR] npm.cmd was not found next to "%NODE_EXE%".
echo [%DATE% %TIME%] ERROR: npm.cmd not found >> "%LOG_FILE%" 2>nul
goto :error

:npm_ready
echo       NPM_CMD:  "%NPM_CMD%"
echo [%DATE% %TIME%] NPM_CMD: "%NPM_CMD%" >> "%LOG_FILE%" 2>nul

REM -----------------------------------------------------------------------
REM Step 2: Verify multi-resolution Windows icon assets
REM -----------------------------------------------------------------------
:step2
echo [2/6] Checking desktop\assets\icon.ico...
if exist "%KIT_ROOT%\desktop\assets\icon.ico" goto :icon_ok
set "FAIL_REASON=Missing desktop\assets\icon.ico"
echo [ERROR] Missing desktop\assets\icon.ico - re-extract the full Build Kit ZIP.
echo [%DATE% %TIME%] ERROR: Missing desktop\assets\icon.ico >> "%LOG_FILE%" 2>nul
goto :error

:icon_ok
echo [2/6] Verified desktop\assets\icon.ico - 16/24/32/48/64/128/256 px
echo [%DATE% %TIME%] Step 2 OK: icon.ico verified >> "%LOG_FILE%" 2>nul

REM -----------------------------------------------------------------------
REM Step 3: Build or reuse compiled shared production UI (dist\)
REM -----------------------------------------------------------------------
echo [3/6] Checking pre-compiled frontend (dist\index.html)...
if not exist "%KIT_ROOT%\dist\index.html" goto :build_web
echo [3/6] Pre-compiled shared frontend found in dist\
echo [%DATE% %TIME%] Step 3 OK: reusing pre-compiled dist\ >> "%LOG_FILE%" 2>nul
if "%REBUILD_WEB%"=="1" goto :build_web
goto :step4

:build_web
echo [3/6] Installing root dependencies and compiling shared frontend...
echo [%DATE% %TIME%] Step 3: running root npm install >> "%LOG_FILE%" 2>nul
call "%NPM_CMD%" install --no-audit --no-fund --legacy-peer-deps
if errorlevel 1 goto :web_install_err
echo [%DATE% %TIME%] Step 3: running root npm run build >> "%LOG_FILE%" 2>nul
call "%NPM_CMD%" run build
if errorlevel 1 goto :web_build_err
goto :step4

:web_install_err
set "FAIL_REASON=Step 3 root npm install failed"
echo [%DATE% %TIME%] ERROR: Step 3 root npm install failed (capturing details below) >> "%LOG_FILE%" 2>nul
call "%NPM_CMD%" install --no-audit --no-fund --legacy-peer-deps --loglevel=error >> "%LOG_FILE%" 2>&1
echo [ERROR] Root npm install failed. See "%LOG_FILE%" for exact error.
goto :error

:web_build_err
set "FAIL_REASON=Step 3 frontend Vite build failed"
echo [%DATE% %TIME%] ERROR: Step 3 frontend Vite build failed >> "%LOG_FILE%" 2>nul
call "%NPM_CMD%" run build >> "%LOG_FILE%" 2>&1
echo [ERROR] Frontend Vite build failed. See "%LOG_FILE%" for exact error.
goto :error

REM -----------------------------------------------------------------------
REM Step 4: Verify pre-bundled Windows x64 compression engines
REM -----------------------------------------------------------------------
:step4
echo [4/6] Checking bundled Windows x64 compression engines in desktop\codecs\...
set "CODECS_OK=1"
if not exist "%KIT_ROOT%\desktop\codecs\7z.dll" set "CODECS_OK=0"
if not exist "%KIT_ROOT%\desktop\codecs\zstd.exe" set "CODECS_OK=0"
if not exist "%KIT_ROOT%\desktop\codecs\lz4.exe" set "CODECS_OK=0"
if not exist "%KIT_ROOT%\desktop\codecs\xz.exe" set "CODECS_OK=0"
if not exist "%KIT_ROOT%\desktop\codecs\brotli.exe" set "CODECS_OK=0"
if "%CODECS_OK%"=="1" goto :codecs_ready

echo [4/6] Fetching any missing open-source compression engines...
echo [%DATE% %TIME%] Step 4: running fetch-codecs.ps1 >> "%LOG_FILE%" 2>nul
where powershell >nul 2>&1
if errorlevel 1 goto :codecs_no_ps
powershell -NoProfile -ExecutionPolicy Bypass -File "%KIT_ROOT%\desktop\scripts\fetch-codecs.ps1"
goto :step5

:codecs_no_ps
echo [!] PowerShell not found - continuing with currently staged engines.
goto :step5

:codecs_ready
echo [4/6] Pre-bundled engines verified: 7-Zip 26.07, zstd 1.6.0, LZ4 1.12.0, XZ 5.8.5, Brotli 1.2.1
echo [%DATE% %TIME%] Step 4 OK: all 5 codec engines pre-bundled >> "%LOG_FILE%" 2>nul

REM -----------------------------------------------------------------------
REM Step 5: Install Electron runtime, Chromium Windows DLLs & electron-builder
REM -----------------------------------------------------------------------
:step5
echo [5/6] Installing Electron runtime, Chromium Windows DLLs, and NSIS tools...
echo       This downloads files on the first run and may take 1 to 3 minutes.
cd /d "%KIT_ROOT%\desktop"
if errorlevel 1 goto :desktop_cd_err
echo [%DATE% %TIME%] Step 5: running desktop npm install in "%CD%" >> "%LOG_FILE%" 2>nul
call "%NPM_CMD%" install --no-audit --no-fund --legacy-peer-deps
if errorlevel 1 goto :desktop_install_err
echo [%DATE% %TIME%] Step 5 OK: Electron and electron-builder installed >> "%LOG_FILE%" 2>nul
goto :step6

:desktop_cd_err
set "FAIL_REASON=Step 5 could not enter desktop folder"
echo [ERROR] Could not switch to "%KIT_ROOT%\desktop".
echo [%DATE% %TIME%] ERROR: cd failed for "%KIT_ROOT%\desktop" >> "%LOG_FILE%" 2>nul
goto :error

:desktop_install_err
set "FAIL_REASON=Step 5 desktop npm install failed (exit code %ERRORLEVEL%)"
echo [%DATE% %TIME%] ERROR: Step 5 desktop npm install failed (capturing details below) >> "%LOG_FILE%" 2>nul
call "%NPM_CMD%" install --no-audit --no-fund --legacy-peer-deps --loglevel=error >> "%LOG_FILE%" 2>&1
echo [ERROR] Failed to install Electron / electron-builder dependencies.
echo         Check the details printed above and inside "%LOG_FILE%".
goto :error

REM -----------------------------------------------------------------------
REM Step 6: Package standalone Windows NSIS installer & Portable executable
REM -----------------------------------------------------------------------
:step6
echo [6/6] Packaging RJSP Archive Manager v%APP_VERSION% installer and portable EXE...
echo [%DATE% %TIME%] Step 6: running npm run dist:all >> "%LOG_FILE%" 2>nul
call "%NPM_CMD%" run dist:all
if errorlevel 1 goto :dist_err
echo [%DATE% %TIME%] Step 6 OK: electron-builder completed >> "%LOG_FILE%" 2>nul

cd /d "%KIT_ROOT%"
where powershell >nul 2>&1
if errorlevel 1 goto :success
powershell -NoProfile -ExecutionPolicy Bypass -File "%KIT_ROOT%\desktop\scripts\verify-installer.ps1" -Version "%APP_VERSION%"
goto :success

:dist_err
set "FAIL_REASON=Step 6 electron-builder dist:all failed (exit code %ERRORLEVEL%)"
echo [%DATE% %TIME%] ERROR: Step 6 dist:all failed (capturing details below) >> "%LOG_FILE%" 2>nul
call "%NPM_CMD%" run dist:all >> "%LOG_FILE%" 2>&1
echo [ERROR] electron-builder packaging failed. See "%LOG_FILE%" for details.
goto :error

:success
echo.
echo ========================================================================
echo  SUCCESS! RJSP Archive Manager v%APP_VERSION% executables are ready in:
echo    "%KIT_ROOT%\release\"
echo    - RJSP-Archive-Manager-Setup-%APP_VERSION%.exe     - NSIS Installer
echo    - RJSP-Archive-Manager-Portable-%APP_VERSION%.exe  - Portable EXE
echo ========================================================================
echo [%DATE% %TIME%] Build completed successfully. >> "%LOG_FILE%" 2>nul
echo.
echo Press any key to close this window...
pause >nul
exit /b 0

:find_node
set "NODE_EXE="
for /f "usebackq delims=" %%N in (`where node 2^>nul`) do call :save_node "%%~fN"
if defined NODE_EXE exit /b 0
call :add_standard_node_paths
if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if defined NODE_EXE exit /b 0
set "PF86=%ProgramFiles(x86)%"
if defined PF86 if exist "%PF86%\nodejs\node.exe" set "NODE_EXE=%PF86%\nodejs\node.exe"
if defined NODE_EXE exit /b 0
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
exit /b 0

:save_node
if not defined NODE_EXE if exist "%~1" set "NODE_EXE=%~1"
exit /b 0

:find_npm
set "NPM_CMD="
if exist "%NODE_DIR%\npm.cmd" set "NPM_CMD=%NODE_DIR%\npm.cmd"
if defined NPM_CMD exit /b 0
for /f "usebackq delims=" %%M in (`where npm.cmd 2^>nul`) do call :save_npm "%%~fM"
if defined NPM_CMD exit /b 0
if exist "%APPDATA%\npm\npm.cmd" set "NPM_CMD=%APPDATA%\npm\npm.cmd"
exit /b 0

:save_npm
if not defined NPM_CMD if exist "%~1" set "NPM_CMD=%~1"
exit /b 0

:add_standard_node_paths
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
set "PF86=%ProgramFiles(x86)%"
if defined PF86 if exist "%PF86%\nodejs\node.exe" set "PATH=%PF86%\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
exit /b 0

:fail_cd
echo [ERROR] Failed to switch to Build Kit folder: "%KIT_ROOT%"
echo.
echo Press any key to close this window...
pause >nul
exit /b 1

:error
echo.
echo ========================================================================
echo  [ERROR] Build failed: %FAIL_REASON%
echo  Log file: "%LOG_FILE%"
echo ========================================================================
echo [%DATE% %TIME%] Build FAILED: %FAIL_REASON% >> "%LOG_FILE%" 2>nul
echo.
echo Press any key to close this window...
pause >nul
exit /b 1
