@echo off
setlocal
title HMI-ASRS V2 - Stopping

REM ===========================================================================
REM  HMI-ASRS V2 shutdown - CLIENT PC (deployed release).
REM
REM  Uses `docker compose stop`, never `down -v`. The -v flag deletes the
REM  database volume and everything stored in it. It is never used here and
REM  should never be typed on this machine.
REM ===========================================================================

set "HERE=%~dp0"
cd /d "%HERE%"

where docker >nul 2>&1 || (
    if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" set "PATH=%ProgramFiles%\Docker\Docker\resources\bin;%PATH%"
    if exist "%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin\docker.exe" set "PATH=%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin;%PATH%"
)

echo.
echo  ===========================================================
echo   HMI-ASRS V2 - Shutting down
echo  ===========================================================
echo.

echo Stopping the system...
REM docker-compose.yml requires POSTGRES_PASSWORD even to stop. A folder
REM that has never been started has no .env; any value works for stopping.
if not exist "%HERE%.env" set "POSTGRES_PASSWORD=not-needed-to-stop"
docker compose stop
if errorlevel 1 (
    echo.
    echo   Some containers could not be stopped. Check Docker Desktop.
    echo.
) else (
    echo       Containers stopped. The database is preserved.
)

echo.
echo  ===========================================================
echo   STOPPED
echo.
echo   All data is intact - it lives in a Docker volume, which
echo   stopping does not touch. Double-click the desktop icon or
echo   start-hmi.bat to bring the system back up.
echo  ===========================================================
echo.
"%SystemRoot%\System32\timeout.exe" /t 5
