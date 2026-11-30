<#
.SYNOPSIS
    Put an "ASRS HMI V2" icon on the client PC's desktop.

.DESCRIPTION
    Every path comes from $PSScriptRoot, the folder this script is in when it
    runs, so the shortcut points at wherever the release folder was copied on
    the target machine. No developer path is baked in.

    The shortcut runs start-hmi.bat from this folder: it starts the Docker
    stack, waits until it is healthy, and opens the operator screen
    full-screen. One double-click takes a cold PC to a running screen.

    Idempotent: an existing shortcut is replaced, never duplicated, which is
    why start-hmi.bat calls this on every launch: starting a newer release
    folder moves the desktop icon to it (target, icon, version in the
    tooltip), and an icon somebody deleted comes back. Windows' icon cache is
    refreshed afterwards so a changed icon shows at once.

.PARAMETER AllUsers
    Write to the PUBLIC desktop so every account on the PC sees the icon.
    Needs administrator rights; without them the per-user desktop is used.

.PARAMETER Quiet
    Suppress informational output (used by start-hmi.bat).

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File create-desktop-shortcut.ps1

.EXAMPLE
    # From an elevated prompt, for a shared PC:
    powershell -ExecutionPolicy Bypass -File create-desktop-shortcut.ps1 -AllUsers
#>

[CmdletBinding()]
param(
    [switch]$AllUsers,
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'

function Write-Info($message) {
    if (-not $Quiet) { Write-Host "  $message" }
}

# Checked rather than assumed: a shortcut to a missing target looks installed
# and does nothing.
$target = Join-Path $PSScriptRoot 'start-hmi.bat'
if (-not (Test-Path $target)) {
    throw "start-hmi.bat was not found next to this script ($PSScriptRoot). " +
          "Run this from inside the release folder."
}

# "V2" is in the name so it cannot be confused with the ASRS HMI V3 icon.
$shortcutName = 'ASRS HMI V2.lnk'

# The customer's MHE mark, rewrapped as an .ico by make-icon.ps1. If it is
# missing, fall back to a stock Windows icon instead of failing.
$iconFile = Join-Path $PSScriptRoot 'hmi-asrs-v2.ico'
if (Test-Path $iconFile) {
    $iconLocation = "$iconFile,0"
    Write-Info "Icon: the MHE mark ($iconFile)"
} else {
    $iconLocation = "$env:SystemRoot\System32\shell32.dll,21"
    Write-Info "Icon: hmi-asrs-v2.ico not found, using the stock Windows icon."
}

$version = ''
$versionFile = Join-Path $PSScriptRoot 'VERSION.txt'
if (Test-Path $versionFile) { $version = (Get-Content $versionFile -TotalCount 1).Trim() }

$desktops = @()
if ($AllUsers) {
    $desktops += (Join-Path $env:PUBLIC 'Desktop')
}
$desktops += [Environment]::GetFolderPath('Desktop')

$created = $false
foreach ($desktop in $desktops) {
    $path = Join-Path $desktop $shortcutName
    try {
        if (-not (Test-Path $desktop)) { continue }

        # Deleted first, so Explorer redraws the icon instead of keeping the
        # old one it has on screen.
        $previousTarget = $null
        if (Test-Path $path) {
            $previousTarget = (New-Object -ComObject WScript.Shell).CreateShortcut($path).TargetPath
            Remove-Item $path -Force
        }

        $shell = New-Object -ComObject WScript.Shell
        $link = $shell.CreateShortcut($path)
        $link.TargetPath = $target
        # The release folder, so docker compose finds ./docker-compose.yml and
        # ./.env. Without it the shortcut runs from the desktop and compose
        # fails with "no configuration file provided".
        $link.WorkingDirectory = $PSScriptRoot
        $link.Description = "Start the Park Royal ASRS HMI and open it full-screen (release $version)"
        # 7 = minimised: the launcher console has nothing the operator needs
        # unless something fails, and then it pauses with the reason.
        $link.WindowStyle = 7
        $link.IconLocation = $iconLocation
        $link.Save()

        if ($previousTarget -and ($previousTarget -ne $target)) {
            Write-Host "      Desktop icon moved to this release ($version): $PSScriptRoot"
        } elseif ($previousTarget) {
            Write-Host "      Desktop icon is up to date ($version)."
        } else {
            Write-Host "      Desktop icon created ($version): $path"
        }
        $created = $true
        # Only the first writable desktop gets one, so -AllUsers never shows
        # the operator two identical icons.
        break
    }
    catch {
        # Usually "access denied" on the public desktop without elevation.
        Write-Info "Could not write to $desktop ($($_.Exception.Message.Trim()))."
    }
}

# Refresh Windows' icon cache so a changed icon shows without signing out.
# ie4uinit is part of Windows 10/11; never fatal.
try {
    $ie4uinit = Join-Path $env:SystemRoot 'System32\ie4uinit.exe'
    if (Test-Path $ie4uinit) { Start-Process -FilePath $ie4uinit -ArgumentList '-show' -WindowStyle Hidden -Wait }
} catch { }

if (-not $created) {
    throw "No desktop folder could be written. Create the shortcut by hand: " +
          "right-click the desktop -> New -> Shortcut -> $target"
}
