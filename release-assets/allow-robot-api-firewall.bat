@echo off
setlocal
title HMI-ASRS V2 - Allow the robot API through Windows Firewall

REM ===========================================================================
REM  Run ONCE per PC, as administrator: lets SEER M4 reach the HMI robot API
REM  (TCP port ROBOT_API_PORT from .env, default 8090) through Windows
REM  Firewall. Only that port is opened; the operator screen stays local.
REM
REM    allow-robot-api-firewall.bat                 allow from any address
REM    allow-robot-api-firewall.bat 192.168.1.20    allow only the M4 server
REM
REM  Running it again replaces the rule. To remove it:
REM    netsh advfirewall firewall delete rule name="HMI-ASRS V2 robot API"
REM ===========================================================================

set "HERE=%~dp0"
cd /d "%HERE%"

net session >nul 2>&1
if errorlevel 1 (
    echo Asking Windows for administrator rights...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -ArgumentList '%~1' -Verb RunAs"
    exit /b 0
)

set "ROBOT_API_PORT=8090"
if exist ".env" (
    for /f "usebackq eol=# tokens=1,* delims==" %%A in (".env") do (
        if /i "%%A"=="ROBOT_API_PORT" set "ROBOT_API_PORT=%%B"
    )
)

set "REMOTE=any"
if not "%~1"=="" set "REMOTE=%~1"

netsh advfirewall firewall delete rule name="HMI-ASRS V2 robot API" >nul 2>&1
netsh advfirewall firewall add rule name="HMI-ASRS V2 robot API" dir=in action=allow protocol=TCP localport=%ROBOT_API_PORT% remoteip=%REMOTE% profile=any
if errorlevel 1 (
    echo.
    echo   ERROR: the firewall rule could not be added.
    echo.
    pause
    exit /b 1
)

echo.
echo   Done. Port %ROBOT_API_PORT% (robot API) is open for: %REMOTE%
echo.
pause
exit /b 0
