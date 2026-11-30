<#
.SYNOPSIS
    Build the desktop shortcut's .ico from the MHE logo already in the repo.

.DESCRIPTION
    Windows shortcuts need an .ico, and the repository only has the PNG logo
    (frontend/src/logos/mhe-logo-darkmode.png). This script takes that exact
    image and rewraps it in an .ico at the sizes Windows uses. Nothing is
    invented or downloaded; swap the PNG and re-run to change the icon.

    Same approach as ASRS V3's make-icon.ps1:
      * dark-mode logo, because a Windows desktop is as often dark as light;
      * letterboxed onto a transparent square, because the logo is 384x261
        and a straight resize would squash it;
      * 16/32/48/64/128/256 px entries, the sizes Windows picks between,
        each stored as PNG (Vista+ .ico format) to keep the alpha channel.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File make-icon.ps1
#>

[CmdletBinding()]
param(
    [string]$Source,
    [string]$Output
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

# Resolved here, not as parameter defaults: Windows PowerShell 5.1 has not
# bound $PSScriptRoot yet while it binds parameter defaults under -File.
$here = $PSScriptRoot
if (-not $here) { $here = Split-Path -Parent $MyInvocation.MyCommand.Definition }

if (-not $Source) { $Source = Join-Path $here '..\frontend\src\logos\mhe-logo-darkmode.png' }
if (-not $Output) { $Output = Join-Path $here 'hmi-asrs-v2.ico' }

$Source = [System.IO.Path]::GetFullPath($Source)
$Output = [System.IO.Path]::GetFullPath($Output)
if (-not (Test-Path $Source)) {
    throw "Source logo not found: $Source"
}

Write-Host "  Source: $Source"
$src = [System.Drawing.Image]::FromFile($Source)

$sizes = @(16, 32, 48, 64, 128, 256)
$pngs = @()

foreach ($size in $sizes) {
    $canvas = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($canvas)
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode   = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality

    # Fit inside the square, preserving aspect ratio, centred.
    $scale = [Math]::Min($size / $src.Width, $size / $src.Height)
    $w = [int][Math]::Round($src.Width * $scale)
    $h = [int][Math]::Round($src.Height * $scale)
    $x = [int][Math]::Round(($size - $w) / 2)
    $y = [int][Math]::Round(($size - $h) / 2)
    $g.DrawImage($src, $x, $y, $w, $h)
    $g.Dispose()

    $ms = New-Object System.IO.MemoryStream
    $canvas.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngs += ,($ms.ToArray())
    $ms.Dispose()
    $canvas.Dispose()
}
$src.Dispose()

# ICONDIR (reserved, type=1, count), then one 16-byte ICONDIRENTRY per size,
# then the PNG payloads. A 256 px dimension is stored as 0 (one-byte field).
$out = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($out)

$bw.Write([UInt16]0)
$bw.Write([UInt16]1)
$bw.Write([UInt16]$sizes.Count)

$offset = 6 + (16 * $sizes.Count)
for ($i = 0; $i -lt $sizes.Count; $i++) {
    $dim = $sizes[$i]
    $byteDim = if ($dim -ge 256) { 0 } else { $dim }
    $bw.Write([Byte]$byteDim)
    $bw.Write([Byte]$byteDim)
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]32)
    $bw.Write([UInt32]$pngs[$i].Length)
    $bw.Write([UInt32]$offset)
    $offset += $pngs[$i].Length
}

foreach ($png in $pngs) { $bw.Write($png) }

$bw.Flush()
[System.IO.File]::WriteAllBytes($Output, $out.ToArray())
$bw.Dispose()
$out.Dispose()

$len = (Get-Item $Output).Length
Write-Host "  Wrote: $Output  ($len bytes, $($sizes.Count) sizes: $($sizes -join ', '))"
