<#
.SYNOPSIS
    Makes sure this release folder has a complete .env. Called by start-hmi.bat.

.DESCRIPTION
    1. No .env here: copy the one from the newest other "hmi-asrs-v2-*" folder
       next to this one (an upgrade), so the database password still matches
       the existing database. Otherwise start from .env.example (first install).
    2. Add every setting that .env.example has and .env does not (settings
       introduced by this release), keeping all existing values.
    3. Replace the first-run placeholders with random values: the database
       password and the robot API key.

    Files are written as UTF-8 without a BOM: docker compose misreads a BOM.
    Prints one line per change. Exit code 1 on failure.
#>
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'

$here = $PSScriptRoot
$envPath = Join-Path $here '.env'
$examplePath = Join-Path $here '.env.example'
$utf8 = New-Object Text.UTF8Encoding($false)

function New-Secret([int]$bytes) {
    $buffer = New-Object byte[] $bytes
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buffer)
    # Letters and digits only: safe inside DATABASE_URL and HTTP headers.
    return ([Convert]::ToBase64String($buffer) -replace '[+/=]', 'x')
}

if (-not (Test-Path $examplePath)) {
    throw ".env.example is missing from $here - copy the release folder across again."
}

if (-not (Test-Path $envPath)) {
    $parent = Split-Path $here -Parent
    $previous = Get-ChildItem -Path $parent -Directory -Filter 'hmi-asrs-v2-*' -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName.TrimEnd('\') -ne $here.TrimEnd('\') -and (Test-Path (Join-Path $_.FullName '.env')) } |
        Sort-Object { (Get-Item (Join-Path $_.FullName '.env')).LastWriteTime } -Descending |
        Select-Object -First 1
    if ($previous) {
        Copy-Item (Join-Path $previous.FullName '.env') $envPath
        Write-Host "      Settings copied from the previous release: $($previous.Name)\.env"
    } else {
        Copy-Item $examplePath $envPath
        Write-Host "      First install - created .env."
    }
}

$text = [IO.File]::ReadAllText($envPath)
$existing = @{}
foreach ($line in ($text -split "`r?`n")) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=') { $existing[$Matches[1]] = $true }
}

$added = @()
foreach ($line in ([IO.File]::ReadAllLines($examplePath))) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=' -and -not $existing.ContainsKey($Matches[1])) {
        $added += $line
        $existing[$Matches[1]] = $true
    }
}
if ($added.Count -gt 0) {
    if (-not $text.EndsWith("`n")) { $text += "`r`n" }
    $stamp = Get-Date -Format 'yyyy-MM-dd'
    $text += "`r`n# Added by start-hmi.bat on $stamp (new in this release; see .env.example)`r`n"
    $text += (($added -join "`r`n") + "`r`n")
    Write-Host ("      Added new settings: " + (($added | ForEach-Object { ($_ -split '=')[0] }) -join ', '))
}

# An empty ASRS_BASE_URL was made before the ASRS address was known. Fill it
# in from .env.example once a release carries the address; a value already
# set is never changed.
$exampleUrl = [regex]::Match([IO.File]::ReadAllText($examplePath), '(?m)^[ \t]*ASRS_BASE_URL[ \t]*=[ \t]*([^\s#]+)')
if ($exampleUrl.Success -and $text -match '(?m)^[ \t]*ASRS_BASE_URL[ \t]*=[ \t]*\r?$') {
    $text = $text -replace '(?m)^([ \t]*ASRS_BASE_URL[ \t]*=)[ \t]*(?=\r?$)', ('${1}' + $exampleUrl.Groups[1].Value)
    Write-Host "      ASRS address set: ASRS_BASE_URL=$($exampleUrl.Groups[1].Value)"
}

if ($text -match 'replace-me-before-first-run') {
    $text = $text -replace 'replace-me-before-first-run', (New-Secret 18)
    Write-Host "      Generated a random database password."
}
if ($text -match 'generate-on-first-run') {
    $text = $text -replace 'generate-on-first-run', (New-Secret 24)
    Write-Host "      Generated a robot API key (ROBOT_API_KEYS in .env)."
}

[IO.File]::WriteAllText($envPath, $text, $utf8)
exit 0
