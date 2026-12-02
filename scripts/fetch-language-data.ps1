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

$manifest = [ordered]@{ release = $release; source = 'scriptin/jmdict-simplified; underlying JMdict/KANJIDIC2 by EDRDG'; updatedAtUtc = [DateTime]::UtcNow.ToString('o'); files = $files; datasets = $records }
$manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $DataDirectory 'manifest.json') -Encoding UTF8
Write-Host "Verified language data release $release in $DataDirectory"
