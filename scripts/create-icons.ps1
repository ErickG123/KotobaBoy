[CmdletBinding(SupportsShouldProcess=$true)]
param()

$ErrorActionPreference = 'Stop'
$iconDirectory = Join-Path $PSScriptRoot '..\apps\desktop\src-tauri\icons'
New-Item -ItemType Directory -Force -Path $iconDirectory | Out-Null
$iconPath = Join-Path $iconDirectory 'icon.ico'
if ((Test-Path $iconPath) -and -not $PSCmdlet.ShouldProcess($iconPath, 'regenerar os ícones KotobaBoy')) {
    return
}

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class KotobaBoyIconNative {
  [DllImport("user32.dll", SetLastError=true)]
  public static extern bool DestroyIcon(IntPtr handle);
}
'@

$bitmap = New-Object System.Drawing.Bitmap 256, 256, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.Color]::FromArgb(23, 75, 61))

$gold = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(233, 217, 150)), 7
$screenFill = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(191, 216, 182))
$dark = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(23, 75, 61))
$light = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(233, 217, 150))
$muted = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(113, 162, 133))
$graphics.FillRectangle($screenFill, 42, 34, 172, 117)
$graphics.DrawRectangle($gold, 42, 34, 172, 117)
$graphics.FillEllipse($light, 162, 52, 22, 22)
$hill = New-Object System.Drawing.Point[] 4
$hill[0] = New-Object System.Drawing.Point 42, 132
$hill[1] = New-Object System.Drawing.Point 87, 78
$hill[2] = New-Object System.Drawing.Point 125, 132
$hill[3] = New-Object System.Drawing.Point 42, 132
$graphics.FillPolygon($muted, $hill)
$hillTwo = New-Object System.Drawing.Point[] 4
$hillTwo[0] = New-Object System.Drawing.Point 91, 132
$hillTwo[1] = New-Object System.Drawing.Point 154, 69
$hillTwo[2] = New-Object System.Drawing.Point 214, 132
$hillTwo[3] = New-Object System.Drawing.Point 91, 132
$graphics.FillPolygon($dark, $hillTwo)
$graphics.FillEllipse($gold.Brush, 54, 187, 34, 34)
$graphics.FillEllipse($gold.Brush, 99, 177, 24, 24)
$graphics.FillEllipse($gold.Brush, 131, 192, 24, 24)
$graphics.FillEllipse($gold.Brush, 169, 177, 24, 24)
$graphics.FillEllipse($gold.Brush, 198, 192, 24, 24)

foreach ($size in @(256, 128, 32)) {
    $target = Join-Path $iconDirectory ("{0}x{0}.png" -f $size)
    $scaled = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $scaledGraphics = [System.Drawing.Graphics]::FromImage($scaled)
    $scaledGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $scaledGraphics.DrawImage($bitmap, 0, 0, $size, $size)
    $scaled.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)
    if ($size -eq 256) {
        $scaled.Save((Join-Path $iconDirectory '128x128@2x.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    }
    $scaledGraphics.Dispose()
    $scaled.Dispose()
}

$handle = $bitmap.GetHicon()
try {
    $icon = [System.Drawing.Icon]::FromHandle($handle)
    $stream = [System.IO.File]::Open($iconPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
    try { $icon.Save($stream) } finally { $stream.Dispose(); $icon.Dispose() }
} finally {
    [void][KotobaBoyIconNative]::DestroyIcon($handle)
}

$graphics.Dispose()
$bitmap.Dispose()
$gold.Dispose()
$screenFill.Dispose()
$dark.Dispose()
$light.Dispose()
$muted.Dispose()
Write-Host "Ícones gerados em $iconDirectory"
