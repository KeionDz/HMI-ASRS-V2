@echo off
setlocal enabledelayedexpansion
title HMI-ASRS V2 - Starting

REM ===========================================================================
REM  HMI-ASRS V2 launcher - CLIENT PC (deployed release).
REM
REM  Ships inside a release folder. It never builds anything: it loads the
REM  image archive carried over with the folder, starts the stack from those
REM  images, then opens the operator screen full-screen.
REM
REM  This PC needs Docker Desktop and nothing else.
REM
REM    hmi-asrs-v2-images-<version>.tar   screen, backend + PostgreSQL images
REM    docker-compose.yml                 runs those images; builds nothing
REM    .env                               settings, DB password, robot API key
REM                                       (made on first run, or copied from the
REM                                       previous release folder - prepare-env.ps1)
REM    VERSION.txt                        which image version this folder expects
REM
REM  Arguments:
REM    (none)      interactive start, as from the desktop icon
REM    autostart   started by Windows at logon: wait for Docker, never pause
REM    check       start and verify only: no desktop icon, no kiosk, no pause
REM ===========================================================================

set "HERE=%~dp0"
cd /d "%HERE%"

set "MODE=interactive"
if /i "%~1"=="autostart" set "MODE=autostart"
if /i "%~1"=="check"     set "MODE=check"

echo.
echo  ===========================================================
echo   HMI-ASRS V2 - Park Royal operator screen
echo   Starting up. This window can be closed once it says READY.
echo  ===========================================================
echo.

REM Docker Desktop installs per user and does not always put its CLI on PATH.
where docker >nul 2>&1 || (
    if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" set "PATH=%ProgramFiles%\Docker\Docker\resources\bin;%PATH%"
    if exist "%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin\docker.exe" set "PATH=%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin;%PATH%"
)

REM --------------------------------------------------------------- 1. Docker
echo [1/5] Checking Docker Desktop...
if "%MODE%"=="autostart" (
    call :waitdocker
) else (
    call :checkdocker
)
if errorlevel 1 exit /b 1

REM ------------------------------------------------------- 2. Configuration
echo [2/5] Checking configuration...
REM prepare-env.ps1: creates .env on a first install, or copies it from the
REM previous release folder on an upgrade (so the database password still
REM matches), then adds any settings new in this release.
powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%prepare-env.ps1"
if errorlevel 1 (
    echo.
    echo   ERROR: .env could not be prepared. Copy .env from the previous
    echo   release folder into this one, then run this file again.
    echo.
    call :pausemaybe
    exit /b 1
)

findstr /b /c:"POSTGRES_PASSWORD=replace-me-before-first-run" ".env" >nul 2>&1
if not errorlevel 1 (
    echo.
    echo   ERROR: POSTGRES_PASSWORD in .env is still the placeholder value.
    echo   Open .env and set a real one, then run this file again.
    echo.
    call :pausemaybe
    exit /b 1
)

REM Ports of the operator screen and the robot API. Defaults 8080 / 8090.
set "HMI_PORT=8080"
set "ROBOT_API_PORT=8090"
for /f "usebackq eol=# tokens=1,* delims==" %%A in (".env") do (
    if /i "%%A"=="HMI_PORT" set "HMI_PORT=%%B"
    if /i "%%A"=="ROBOT_API_PORT" set "ROBOT_API_PORT=%%B"
)

set "VERSION="
if exist "%HERE%VERSION.txt" set /p VERSION=<"%HERE%VERSION.txt"
if "%VERSION%"=="" (
    echo.
    echo   ERROR: VERSION.txt is missing or empty. This release folder is
    echo   incomplete - copy it across again.
    echo.
    call :pausemaybe
    exit /b 1
)
echo       Configuration present. Release %VERSION%.

REM ---------------------------------------------------- 3. Load the images
REM Skipped when both images are already loaded, so a daily restart does not
REM re-read the archive.
echo [3/5] Checking the application images...
set "IMAGES_OK=1"
docker image inspect hmi-asrs-v2-frontend:%VERSION% >nul 2>&1 || set "IMAGES_OK=0"
docker image inspect hmi-asrs-v2-backend:%VERSION% >nul 2>&1 || set "IMAGES_OK=0"
docker image inspect postgres:16-alpine >nul 2>&1 || set "IMAGES_OK=0"
if "%IMAGES_OK%"=="0" (
    echo       First run for this version - loading images from the archive.
    if not exist "%HERE%hmi-asrs-v2-images-%VERSION%.tar" (
        echo.
        echo   ERROR: hmi-asrs-v2-images-%VERSION%.tar is not in this folder.
        echo   It is the largest file in the release - copy it across and run
        echo   this file again.
        echo.
        call :pausemaybe
        exit /b 1
    )
    docker load -i "%HERE%hmi-asrs-v2-images-%VERSION%.tar"
    if errorlevel 1 (
        echo.
        echo   ERROR: loading the images failed. The archive may have been
        echo   truncated in transfer - copy it across again.
        echo.
        call :pausemaybe
        exit /b 1
    )
) else (
    echo       Images for %VERSION% are already loaded.
)

REM docker-compose.yml selects the image tag with ${HMI_VERSION}. Set in the
REM process environment, so the operator's .env is never rewritten.
set "HMI_VERSION=%VERSION%"

REM This PC's IPv4 addresses: shown at READY and passed to the backend for
REM the developer panel (the container cannot see them).
set "PC_IPS="
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notmatch '^(127|169\.254)\.' -and $_.InterfaceAlias -notmatch 'vEthernet|WSL|Docker|Loopback' }).IPAddress -join ' '"`) do set "PC_IPS=%%I"
set "HMI_HOST_IPS=%PC_IPS%"

REM --------------------------------------------------- 4. Start the stack
echo [4/5] Starting the system...
if not exist "%HERE%data\event-inbox" mkdir "%HERE%data\event-inbox" >nul 2>&1
docker compose up -d --remove-orphans
if errorlevel 1 (
    echo.
    echo   ERROR: the system failed to start.
    echo.
    echo   The most common cause is that port %HMI_PORT%, %ROBOT_API_PORT% or 5432
    echo   is already in use on this PC. Change HMI_PORT, ROBOT_API_PORT or
    echo   POSTGRES_PORT in .env.
    echo.
    echo   To see the full reason:   docker compose logs
    echo.
    call :pausemaybe
    exit /b 1
)

REM ----------------------------------------------------- 5. Wait for ready
echo [5/5] Waiting for the system to be ready...
call :waitfor hmi-v2-postgres "the database" 120
if errorlevel 1 exit /b 1
call :waitfor hmi-v2-backend "the HMI server" 120
if errorlevel 1 exit /b 1
call :waitfor hmi-v2-frontend "the operator screen" 60
if errorlevel 1 exit /b 1

REM ----------------------------------------------- Desktop shortcut + kiosk
REM The shortcut is rewritten on every launch, so starting a new release
REM folder moves the desktop icon to it (target, icon and version), and a
REM deleted icon comes back. Never fatal.
if not "%MODE%"=="check" if exist "%HERE%create-desktop-shortcut.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%create-desktop-shortcut.ps1" -Quiet
    if errorlevel 1 echo       NOTE: the desktop icon could not be updated - see README-DEPLOY.md.
)

REM The robot API is reachable from SEER M4 only if Windows Firewall lets
REM port %ROBOT_API_PORT% in. Checked, not changed (that needs administrator).
set "FIREWALL_OK=1"
netsh advfirewall firewall show rule name="HMI-ASRS V2 robot API" >nul 2>&1 || set "FIREWALL_OK=0"

set "HMI_KIOSK_URL=http://localhost:%HMI_PORT%"
if not "%MODE%"=="check" (
    if exist "%HERE%open-kiosk.bat" (
        call "%HERE%open-kiosk.bat"
    ) else (
        start "" "%HMI_KIOSK_URL%"
    )
)

echo.
echo  ===========================================================
echo   READY
echo.
echo   Operator screen:   %HMI_KIOSK_URL%
echo   Release:           %VERSION%
echo.
echo   Robot API for SEER M4 (key: ROBOT_API_KEYS in .env):
if defined PC_IPS (
    for %%I in (%PC_IPS%) do echo     http://%%I:%ROBOT_API_PORT%/api/robot/v1
) else (
    echo     http://THIS-PC-IP:%ROBOT_API_PORT%/api/robot/v1
)
if "%FIREWALL_OK%"=="0" (
    echo.
    echo   NOTE: Windows Firewall has no rule for port %ROBOT_API_PORT% yet, so
    echo   SEER M4 may not reach the robot API. Right-click
    echo   allow-robot-api-firewall.bat ^> Run as administrator, once.
)
echo.
echo   Everything runs in the background, and this window can be
echo   closed. To shut everything down, double-click stop-hmi.bat
echo  ===========================================================
echo.
call :pausemaybe
exit /b 0

REM ===========================================================================
REM  :pausemaybe - pause only when a person started this file.
REM ===========================================================================
:pausemaybe
if "%MODE%"=="interactive" pause
exit /b 0

REM ===========================================================================
REM  :checkdocker - interactive path: say what is wrong and stop.
REM ===========================================================================
:checkdocker
docker info >nul 2>&1
if errorlevel 1 (
    echo.
    echo   ERROR: Docker Desktop is not running.
    echo.
    echo   Open Docker Desktop from the Start menu, wait until its whale icon
    echo   in the taskbar stops animating, then run this file again.
    echo.
    call :pausemaybe
    exit /b 1
)
echo       Docker is running.
exit /b 0

REM ===========================================================================
REM  :waitdocker - autostart path: Docker Desktop is still starting at logon,
REM  so wait up to five minutes instead of failing.
REM ===========================================================================
:waitdocker
setlocal enabledelayedexpansion
echo       Autostart - waiting for Docker Desktop to finish starting.
set /a DWAITED=0
:dockerwait
docker info >nul 2>&1
if not errorlevel 1 (
    echo       Docker is running.
    endlocal
    exit /b 0
)
set /a DWAITED+=1
if !DWAITED! GEQ 300 (
    echo.
    echo   ERROR: Docker Desktop did not start within 5 minutes.
    echo   Check Docker Desktop ^> Settings ^> General ^> Start when you sign in.
    echo.
    endlocal
    exit /b 1
)
"%SystemRoot%\System32\timeout.exe" /t 1 /nobreak >nul 2>&1 || ping -n 2 127.0.0.1 >nul 2>&1
goto dockerwait

REM ===========================================================================
REM  :waitfor <container> <description> <timeout-seconds>
REM ===========================================================================
:waitfor
setlocal enabledelayedexpansion
set "CNAME=%~1"
set "CDESC=%~2"
set "CLIMIT=%~3"
set /a WAITED=0
echo       Waiting for %CDESC%...

:waitloop
set "STATUS="
for /f "usebackq tokens=*" %%S in (`docker inspect --format "{{.State.Health.Status}}" %CNAME% 2^>nul`) do set "STATUS=%%S"
if /i "!STATUS!"=="healthy" (
    echo       %CDESC% is ready.
    endlocal
    exit /b 0
)

set "RUNNING="
for /f "usebackq tokens=*" %%R in (`docker inspect --format "{{.State.Running}}" %CNAME% 2^>nul`) do set "RUNNING=%%R"
if /i "!RUNNING!"=="false" (
    echo.
    echo   ERROR: %CDESC% stopped unexpectedly.
    echo   Run:  docker logs %CNAME%
    echo.
    endlocal
    call :pausemaybe
    exit /b 1
)

set /a WAITED+=1
if !WAITED! GEQ %CLIMIT% (
    echo.
    echo   ERROR: %CDESC% did not become ready within %CLIMIT% seconds.
    echo   Run:  docker logs %CNAME%
    echo.
    endlocal
    call :pausemaybe
    exit /b 1
)
"%SystemRoot%\System32\timeout.exe" /t 1 /nobreak >nul 2>&1 || ping -n 2 127.0.0.1 >nul 2>&1
goto waitloop
