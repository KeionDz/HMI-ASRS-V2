@echo off
setlocal enabledelayedexpansion

REM ===========================================================================
REM  Open the HMI-ASRS V2 operator screen full-screen (kiosk mode).
REM
REM  Called by start-hmi.bat once the stack is healthy. Also safe to run by
REM  hand to bring the screen back after somebody closes it, without
REM  restarting anything. Leave kiosk mode with Alt+F4.
REM
REM  Arguments:
REM    windowed   open in a normal browser window instead
REM    nowait     skip waiting for the screen to answer
REM    chrome     prefer Google Chrome
REM    edge       prefer Microsoft Edge
REM
REM  Settings (environment variables):
REM    HMI_KIOSK_URL            default http://localhost:8080
REM    HMI_KIOSK_WAIT_SECONDS   default 60
REM    HMI_KIOSK_BROWSER_PATH   full path to a specific chrome.exe / msedge.exe
REM ===========================================================================

if not defined HMI_KIOSK_URL set "HMI_KIOSK_URL=http://localhost:8080"
if not defined HMI_KIOSK_WAIT_SECONDS set "HMI_KIOSK_WAIT_SECONDS=60"
if not defined HMI_KIOSK_BROWSER set "HMI_KIOSK_BROWSER=auto"

set "URL=%HMI_KIOSK_URL%"
set "MODE=kiosk"
set "WAIT=1"
if /i "%~1"=="windowed" set "MODE=windowed"
if /i "%~1"=="nowait"   set "WAIT=0"
if /i "%~1"=="chrome"   set "HMI_KIOSK_BROWSER=chrome"
if /i "%~1"=="edge"     set "HMI_KIOSK_BROWSER=edge"

if "%WAIT%"=="0" goto :ready
if /i "%MODE%"=="windowed" goto :ready

echo   Waiting for the operator screen at %URL% ...
set /a WAITED=0
:waitloop
curl.exe --silent --head --max-time 3 --output NUL "%URL%" >nul 2>&1
if not errorlevel 1 goto :ready
set /a WAITED+=1
if !WAITED! GEQ %HMI_KIOSK_WAIT_SECONDS% (
    echo.
    echo   WARNING: the screen did not answer at %URL% within %HMI_KIOSK_WAIT_SECONDS% seconds.
    echo            Opening the browser anyway. Check with:  docker compose ps
    echo.
    goto :ready
)
"%SystemRoot%\System32\timeout.exe" /t 1 /nobreak >nul 2>&1 || ping -n 2 127.0.0.1 >nul 2>&1
goto :waitloop

:ready
if /i "%MODE%"=="windowed" (
    echo   Opening the operator screen in a normal browser window.
    start "" "%URL%"
    exit /b 0
)

REM A dedicated browser profile: the kiosk never shares tabs, sessions or
REM "restore pages?" prompts with anyone's normal browsing on this PC.
set "PROFILE=%LOCALAPPDATA%\HMI-ASRS-V2\browser-profile"
if not exist "%PROFILE%" mkdir "%PROFILE%" >nul 2>&1

set "BROWSER="
set "BROWSER_KIND="
if defined HMI_KIOSK_BROWSER_PATH (
    if exist "%HMI_KIOSK_BROWSER_PATH%" (
        set "BROWSER=%HMI_KIOSK_BROWSER_PATH%"
        set "BROWSER_KIND=chrome"
        echo %HMI_KIOSK_BROWSER_PATH% | findstr /i "msedge" >nul && set "BROWSER_KIND=edge"
    ) else (
        echo   WARNING: HMI_KIOSK_BROWSER_PATH does not exist: %HMI_KIOSK_BROWSER_PATH%
        echo            Falling back to auto-detection.
    )
)

if not defined BROWSER if /i not "%HMI_KIOSK_BROWSER%"=="edge" (
    for %%P in (
        "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
        "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
        "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
    ) do if not defined BROWSER if exist %%P (
        set "BROWSER=%%~P"
        set "BROWSER_KIND=chrome"
    )
)
if not defined BROWSER if /i not "%HMI_KIOSK_BROWSER%"=="chrome" (
    for %%P in (
        "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
        "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
    ) do if not defined BROWSER if exist %%P (
        set "BROWSER=%%~P"
        set "BROWSER_KIND=edge"
    )
)

if not defined BROWSER (
    echo.
    echo   NOTE: neither Chrome nor Edge was found, so the screen opens in the
    echo         default browser and is NOT full-screen. Press F11 for full screen.
    echo.
    start "" "%URL%"
    exit /b 0
)

set "FLAGS=--kiosk --start-fullscreen --no-first-run --no-default-browser-check"
set "FLAGS=%FLAGS% --disable-session-crashed-bubble --disable-infobars --noerrdialogs"
set "FLAGS=%FLAGS% --disable-pinch --overscroll-history-navigation=0"
set "FLAGS=%FLAGS% --disable-features=Translate,TranslateUI"
set "FLAGS=%FLAGS% --password-store=basic"
if /i "%BROWSER_KIND%"=="edge" (
    set "FLAGS=%FLAGS% --edge-kiosk-type=fullscreen --kiosk-idle-timeout-minutes=0"
)
set "FLAGS=%FLAGS% "--user-data-dir=%PROFILE%""

echo   Kiosk browser: %BROWSER_KIND%
echo   Opening the operator screen full-screen at %URL%
start "" "%BROWSER%" %FLAGS% "%URL%"
exit /b 0
