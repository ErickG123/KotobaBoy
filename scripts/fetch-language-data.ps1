[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [string]$DataDirectory = (Join-Path (Split-Path -Parent $PSScriptRoot) 'data/language'),
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$release = '3.6.2+20261201004531'
$base = "https://github.com/scriptin/jmdict-simplified/releases/download/$release"
$datasets = @(
    @{ name = 'jmdict-all'; archive = "jmdict-all-$release.json.zip"; member = 'jmdict-all-3.6.2.json'; output = 'jmdict-all.json'; size = 25163002L; sha256 = '356af617ab9ee1404befffb2263e260dbc3c8b9a56f31983ae9ab123aa130649'; license = 'EDRDG License; derived JSON CC BY-SA 4.0' },
    @{ name = 'kanjidic2-all'; archive = "kanjidic2-all-$release.json.zip"; member = 'kanjidic2-all-3.6.2.json'; output = 'kanjidic2-all.json'; size = 1552881L; sha256 = 'd90987e77140692dd21c2e69cf155c8a998f94aaa12da6dffb2c9ee1f9ec15ae'; license = 'EDRDG License / CC BY-SA 4.0' }
)
$strokeDataset = @{
    name = 'kanjivg-strokes'; archive = 'kanjivg-20260714-main.zip'; output = 'kanjivg-main'
    size = 12650667L; sha256 = 'b5df6cd2bc249dd49b8041eb99e38ba9f8dc6b9ea57962a80084b4a315d1a7fc'
    source = 'https://github.com/KanjiVG/kanjivg/releases/download/r20260714/kanjivg-20260714-main.zip'
    release = 'r20260714'; license = 'CC BY-SA 3.0'; attribution = 'Copyright Ulrich Apel and KanjiVG contributors; https://kanjivg.tagaini.net/'
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if ($WhatIfPreference) {
    foreach ($dataset in $datasets) {
        $archivePath = Join-Path $DataDirectory $dataset.archive
        $outputPath = Join-Path $DataDirectory $dataset.output
        if (-not (Test-Path -LiteralPath $archivePath) -or $Force) { $null = $PSCmdlet.ShouldProcess($archivePath, "Download fixed release $release") }
        if (Test-Path -LiteralPath $archivePath) {
            if (-not (Test-Path -LiteralPath $outputPath) -or $Force) { $null = $PSCmdlet.ShouldProcess($outputPath, 'Extract single verified JSON member') }
        }
    }
    $null = $PSCmdlet.ShouldProcess((Join-Path $DataDirectory $strokeDataset.archive), "Download pinned KanjiVG $($strokeDataset.release)")
    $null = $PSCmdlet.ShouldProcess((Join-Path $DataDirectory $strokeDataset.output), 'Safely extract verified KanjiVG SVG files')
    $null = $PSCmdlet.ShouldProcess((Join-Path $DataDirectory 'manifest.json'), 'Write verified dataset manifest')
    return
}
New-Item -ItemType Directory -Force -Path $DataDirectory | Out-Null
$records = @()
$files = [ordered]@{}
foreach ($dataset in $datasets) {
    $archivePath = Join-Path $DataDirectory $dataset.archive
    $outputPath = Join-Path $DataDirectory $dataset.output
    $temporaryArchive = "$archivePath.download"
    $temporaryOutput = "$outputPath.extracting"
    if (-not (Test-Path -LiteralPath $archivePath) -or $Force) {
        if ($PSCmdlet.ShouldProcess($archivePath, "Download fixed release $release")) {
            Remove-Item -LiteralPath $temporaryArchive -Force -ErrorAction SilentlyContinue
            Invoke-WebRequest -Uri "$base/$($dataset.archive)" -OutFile $temporaryArchive -UseBasicParsing
            $download = Get-Item -LiteralPath $temporaryArchive
            $hash = (Get-FileHash -LiteralPath $temporaryArchive -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($download.Length -ne $dataset.size -or $hash -ne $dataset.sha256) {
                Remove-Item -LiteralPath $temporaryArchive -Force
                throw "Archive integrity check failed: $($dataset.name)"
            }
            Move-Item -LiteralPath $temporaryArchive -Destination $archivePath -Force
        }
    }
    if (-not (Test-Path -LiteralPath $archivePath)) { continue }
    $archiveHash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
    $archiveLength = (Get-Item -LiteralPath $archivePath).Length
    if ($archiveHash -ne $dataset.sha256 -or $archiveLength -ne $dataset.size) { throw "Existing archive does not match the pinned release: $($dataset.name). Use -Force to replace it." }

    if (-not (Test-Path -LiteralPath $outputPath) -or $Force) {
        if ($PSCmdlet.ShouldProcess($outputPath, 'Extract single verified JSON member')) {
            $zip = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
            try {
                $members = @($zip.Entries | Where-Object { -not [string]::IsNullOrWhiteSpace($_.Name) })
                if ($members.Count -ne 1 -or $members[0].FullName -ne $dataset.member -or $members[0].Length -gt 300MB) { throw "Unexpected or oversized archive member: $($dataset.name)" }
                Remove-Item -LiteralPath $temporaryOutput -Force -ErrorAction SilentlyContinue
                $inputStream = $members[0].Open()
                $outputStream = [System.IO.File]::Create($temporaryOutput)
                try { $inputStream.CopyTo($outputStream) } finally { $outputStream.Dispose(); $inputStream.Dispose() }
            } finally { $zip.Dispose() }
            Move-Item -LiteralPath $temporaryOutput -Destination $outputPath -Force
        }
    }
    if (Test-Path -LiteralPath $outputPath) {
        $extractedHash = (Get-FileHash -LiteralPath $outputPath -Algorithm SHA256).Hash.ToLowerInvariant()
        $extractedLength = (Get-Item -LiteralPath $outputPath).Length
        $records += [ordered]@{
            name = $dataset.name; release = $release; source = "$base/$($dataset.archive)"
            archiveSizeBytes = $archiveLength; archiveSha256 = $archiveHash
            extractedFile = $dataset.output; extractedSizeBytes = $extractedLength
            extractedSha256 = $extractedHash
            license = $dataset.license; attribution = 'Electronic Dictionary Research and Development Group (EDRDG) / scriptin/jmdict-simplified'
        }
        $files[$dataset.output] = [ordered]@{ sha256 = $extractedHash; archiveSha256 = $archiveHash; sizeBytes = $extractedLength }
    }
}

$strokeArchive = Join-Path $DataDirectory $strokeDataset.archive
$strokeOutput = Join-Path $DataDirectory $strokeDataset.output
$strokeTemporary = "$strokeOutput.extracting"
$strokeDownload = "$strokeArchive.download"
if (-not (Test-Path -LiteralPath $strokeArchive) -or $Force) {
    if ($PSCmdlet.ShouldProcess($strokeArchive, "Download pinned KanjiVG $($strokeDataset.release)")) {
        Remove-Item -LiteralPath $strokeDownload -Force -ErrorAction SilentlyContinue
        Invoke-WebRequest -Uri $strokeDataset.source -OutFile $strokeDownload -UseBasicParsing
        $download = Get-Item -LiteralPath $strokeDownload
        $hash = (Get-FileHash -LiteralPath $strokeDownload -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($download.Length -ne $strokeDataset.size -or $hash -ne $strokeDataset.sha256) {
            Remove-Item -LiteralPath $strokeDownload -Force
            throw 'KanjiVG archive integrity check failed.'
        }
        Move-Item -LiteralPath $strokeDownload -Destination $strokeArchive -Force
    }
}
if (-not (Test-Path -LiteralPath $strokeArchive)) { throw 'Pinned KanjiVG archive is unavailable.' }
$archiveHash = (Get-FileHash -LiteralPath $strokeArchive -Algorithm SHA256).Hash.ToLowerInvariant()
$archiveLength = (Get-Item -LiteralPath $strokeArchive).Length
if ($archiveHash -ne $strokeDataset.sha256 -or $archiveLength -ne $strokeDataset.size) { throw 'Existing KanjiVG archive does not match the pinned release. Use -Force to replace it.' }
if (-not (Test-Path -LiteralPath $strokeOutput) -or $Force) {
    if ($PSCmdlet.ShouldProcess($strokeOutput, 'Safely extract verified KanjiVG SVG files')) {
        $rootFull = [System.IO.Path]::GetFullPath($DataDirectory).TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
        foreach ($candidate in @($strokeOutput, $strokeTemporary)) {
            $candidateFull = [System.IO.Path]::GetFullPath($candidate)
            if (-not $candidateFull.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'KanjiVG extraction path escaped the language-data directory.' }
        }
        if (Test-Path -LiteralPath $strokeTemporary) { Remove-Item -LiteralPath $strokeTemporary -Recurse -Force }
        $zip = [System.IO.Compression.ZipFile]::OpenRead($strokeArchive)
        try {
            $svgEntries = @($zip.Entries | Where-Object { $_.FullName -match '^kanji/[0-9a-f]{5}\.svg$' })
            if ($svgEntries.Count -lt 6000 -or $svgEntries.Count -gt 8000) { throw "Unexpected KanjiVG file count: $($svgEntries.Count)" }
            New-Item -ItemType Directory -Force -Path $strokeTemporary | Out-Null
            [long]$totalBytes = 0
            foreach ($entry in $svgEntries) {
                if ($entry.Length -gt 262144) { throw "Oversized KanjiVG SVG: $($entry.FullName)" }
                $totalBytes += $entry.Length
                if ($totalBytes -gt 128MB) { throw 'KanjiVG extracted data exceeds the 128 MiB safety limit.' }
                $target = Join-Path $strokeTemporary ($entry.FullName -replace '^kanji/', '')
                $inputStream = $entry.Open()
                $outputStream = [System.IO.File]::Create($target)
                try { $inputStream.CopyTo($outputStream) } finally { $outputStream.Dispose(); $inputStream.Dispose() }
            }
        } finally { $zip.Dispose() }
        if (Test-Path -LiteralPath $strokeOutput) { Remove-Item -LiteralPath $strokeOutput -Recurse -Force }
        Move-Item -LiteralPath $strokeTemporary -Destination $strokeOutput
    }
}
$strokeFiles = @(Get-ChildItem -LiteralPath $strokeOutput -File -Filter '*.svg')
if ($strokeFiles.Count -lt 6000) { throw 'KanjiVG extraction is incomplete.' }
$strokeDigestLines = [System.Text.StringBuilder]::new()
foreach ($file in ($strokeFiles | Sort-Object Name)) {
    $fileHash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    [void]$strokeDigestLines.Append($file.Name).Append(':').Append($fileHash).Append("`n")
}
$shaProvider = [Security.Cryptography.SHA256]::Create()
try {
    $strokeTreeHash = [BitConverter]::ToString($shaProvider.ComputeHash([Text.Encoding]::UTF8.GetBytes($strokeDigestLines.ToString()))).Replace('-', '').ToLowerInvariant()
} finally { $shaProvider.Dispose() }
$files[$strokeDataset.output] = [ordered]@{
    release = $strokeDataset.release; source = $strokeDataset.source; archiveSizeBytes = $archiveLength
    archiveSha256 = $archiveHash; fileCount = $strokeFiles.Count; treeSha256 = $strokeTreeHash; license = $strokeDataset.license
    attribution = $strokeDataset.attribution
}
$records += [ordered]@{
    name = $strokeDataset.name; release = $strokeDataset.release; source = $strokeDataset.source
    archiveSizeBytes = $archiveLength; archiveSha256 = $archiveHash; extractedDirectory = $strokeDataset.output
    fileCount = $strokeFiles.Count; treeSha256 = $strokeTreeHash; license = $strokeDataset.license; attribution = $strokeDataset.attribution
}

$manifest = [ordered]@{ release = $release; source = 'scriptin/jmdict-simplified; underlying JMdict/KANJIDIC2 by EDRDG'; updatedAtUtc = [DateTime]::UtcNow.ToString('o'); files = $files; datasets = $records }
$manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $DataDirectory 'manifest.json') -Encoding UTF8
Write-Host "Verified language data release $release in $DataDirectory"
