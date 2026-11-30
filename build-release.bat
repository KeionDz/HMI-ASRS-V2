@echo off
setlocal enabledelayedexpansion
title HMI-ASRS V2 - Build release

REM ===========================================================================
REM  DEV MACHINE ONLY. Produces the folder that gets carried to the client PC.
REM
REM  Same scheme as ASRS V3's build-release.bat: build the images, write them
REM  to one .tar, and copy the launchers next to it. The client PC needs only
REM  Docker Desktop - no source, no Dockerfile, no Node.js.
REM
REM  This release ships the operator screen (frontend + nginx), the HMI
REM  backend (operator API, robot API for SEER M4, Mao Yuan ASRS client) and
REM  PostgreSQL.
REM
REM  Usage:   build-release.bat  [version]  [nopause]
REM  Example: build-release.bat  2026.11.29
REM           build-release.bat            (defaults to today's date)
REM ===========================================================================

set "ROOT=%~dp0"
set "ASSETS=%ROOT%release-assets"

where docker >nul 2>&1 || (
    if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" set "PATH=%ProgramFiles%\Docker\Docker\resources\bin;%PATH%"
    if exist "%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin\docker.exe" set "PATH=%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin;%PATH%"
)

REM Version tag, defaulting to YYYY.MM.DD. Get-Date rather than %DATE%, which
REM depends on the PC's regional settings.
set "VERSION=%~1"
if "%VERSION%"=="" (
    for /f "usebackq delims=" %%D in (`powershell -NoProfile -Command "Get-Date -Format yyyy.MM.dd"`) do set "VERSION=%%D"
)
set "NOPAUSE=0"
if /i "%~2"=="nopause" set "NOPAUSE=1"

REM The version becomes a Docker tag and a folder name.
echo %VERSION%| findstr /r /c:"^[0-9A-Za-z][0-9A-Za-z._-]*$" >nul
if errorlevel 1 (
    echo.
    echo   ERROR: "%VERSION%" is not a usable version. Use only letters, digits,
    echo   dots, dashes and underscores, e.g.  build-release.bat 2026.11.29
    echo.
    goto :fail
)

set "IMAGE=hmi-asrs-v2-frontend:%VERSION%"
set "BACKEND_IMAGE=hmi-asrs-v2-backend:%VERSION%"
set "PGIMAGE=postgres:16-alpine"
set "OUTDIR=%ROOT%release\hmi-asrs-v2-%VERSION%"

echo.
echo  ===========================================================
echo   HMI-ASRS V2 - building release %VERSION%
echo  ===========================================================
echo.

docker info >nul 2>&1
if errorlevel 1 (
    echo   ERROR: Docker Desktop is not running.
    goto :fail
)

echo [1/4] Building the operator screen and backend images...
docker build -t %IMAGE% "%ROOT%frontend"
if errorlevel 1 (
    echo.
    echo   ERROR: the screen image build failed. Nothing was written.
    goto :fail
)
docker build -t %BACKEND_IMAGE% "%ROOT%backend"
if errorlevel 1 (
    echo.
    echo   ERROR: the backend image build failed. Nothing was written.
    goto :fail
)

echo [2/4] Checking the PostgreSQL image...
docker image inspect %PGIMAGE% >nul 2>&1
if errorlevel 1 (
    docker pull %PGIMAGE%
    if errorlevel 1 (
        echo.
        echo   ERROR: could not pull %PGIMAGE%.
        goto :fail
    )
)

echo [3/4] Writing the image archive...
if not exist "%OUTDIR%" mkdir "%OUTDIR%"

REM PostgreSQL travels in the archive too (unlike V3, which pulls it on the
REM target). Whether the client PC has internet access is not confirmed yet,
REM and the image adds only about 100 MB.
docker save -o "%OUTDIR%\hmi-asrs-v2-images-%VERSION%.tar" %IMAGE% %BACKEND_IMAGE% %PGIMAGE%
if errorlevel 1 (
    echo.
    echo   ERROR: writing the archive failed.
    goto :fail
)

echo [4/4] Copying the deployment files...
copy /y "%ROOT%docker-compose.deploy.yml"           "%OUTDIR%\docker-compose.yml"           >nul
copy /y "%ASSETS%\start-hmi.bat"                    "%OUTDIR%\start-hmi.bat"                >nul
copy /y "%ASSETS%\stop-hmi.bat"                     "%OUTDIR%\stop-hmi.bat"                 >nul
copy /y "%ASSETS%\open-kiosk.bat"                   "%OUTDIR%\open-kiosk.bat"               >nul
copy /y "%ASSETS%\create-desktop-shortcut.ps1"      "%OUTDIR%\create-desktop-shortcut.ps1"  >nul
copy /y "%ASSETS%\prepare-env.ps1"                  "%OUTDIR%\prepare-env.ps1"              >nul
copy /y "%ASSETS%\allow-robot-api-firewall.bat"     "%OUTDIR%\allow-robot-api-firewall.bat" >nul
if exist "%ROOT%docs\postman" (
    if not exist "%OUTDIR%\postman" mkdir "%OUTDIR%\postman"
    copy /y "%ROOT%docs\postman\HMI-ASRS-V2.postman_collection.json"      "%OUTDIR%\postman\" >nul
    copy /y "%ROOT%docs\postman\HMI-ASRS-V2-Site.postman_environment.json" "%OUTDIR%\postman\" >nul
)
REM Guides and documents (PDF) in one docs\ folder: release notes, the robot
REM API document for SEER, the site test plan and the Postman guide.
if not exist "%OUTDIR%\docs" mkdir "%OUTDIR%\docs"
copy /y "%ROOT%docs\*.pdf"                         "%OUTDIR%\docs\"                       >nul
if exist "%ROOT%docs\postman\HMI-ASRS-V2-Postman-Guide.pdf" copy /y "%ROOT%docs\postman\HMI-ASRS-V2-Postman-Guide.pdf" "%OUTDIR%\docs\" >nul
copy /y "%ASSETS%\README-DEPLOY.md"                 "%OUTDIR%\README-DEPLOY.md"             >nul

REM The template only. The real .env holds the database password and is made
REM on the client PC by start-hmi.bat - never baked into a release folder.
copy /y "%ASSETS%\.env.example"                     "%OUTDIR%\.env.example"                 >nul

REM The shortcut icon, rebuilt from the MHE logo so swapping the PNG is enough
REM to change it. Never fatal: the shortcut falls back to a stock icon.
powershell -NoProfile -ExecutionPolicy Bypass -File "%ASSETS%\make-icon.ps1" >nul 2>&1
if exist "%ASSETS%\hmi-asrs-v2.ico" (
    copy /y "%ASSETS%\hmi-asrs-v2.ico"              "%OUTDIR%\hmi-asrs-v2.ico"              >nul
) else (
    echo       NOTE: hmi-asrs-v2.ico could not be produced - the shortcut will
    echo             use the stock Windows icon.
)

REM Which images this folder expects, so launcher and archive cannot drift.
echo %VERSION%> "%OUTDIR%\VERSION.txt"

echo.
echo  ===========================================================
echo   DONE
echo.
echo   Release folder:
echo     %OUTDIR%
echo.
echo   Copy that WHOLE FOLDER to the client PC and double-click
echo   start-hmi.bat there. It loads the images, creates .env,
echo   starts the system and puts the ASRS HMI V2 icon on the
echo   desktop.
echo  ===========================================================
echo.
dir /b "%OUTDIR%"
echo.
if "%NOPAUSE%"=="0" pause
exit /b 0

:fail
echo.
if "%NOPAUSE%"=="0" pause
exit /b 1
