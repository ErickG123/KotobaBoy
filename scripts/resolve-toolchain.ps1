[CmdletBinding(SupportsShouldProcess=$true)]
param([switch]$CheckOnly, [switch]$SkipNpmCheck)

$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'common\toolchain.psm1') -Force
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content -Raw (Join-Path $root 'config\toolchain.json') | ConvertFrom-Json
$toolsRoot = Join-Path $root '.tools'
$downloadRoot = Join-Path $toolsRoot 'downloads'
if (-not $CheckOnly -and -not $WhatIfPreference) { New-Item -ItemType Directory -Force -Path $downloadRoot | Out-Null }

function Get-ToolCandidates([string]$name) {
    $candidates = @(Get-Command "$name.exe" -All -ErrorAction SilentlyContinue | Where-Object { $_.CommandType -eq 'Application' } | Select-Object -ExpandProperty Source)
    $isolated = Join-Path $toolsRoot $name
    if (Test-Path -LiteralPath $isolated) {
        foreach ($versionDirectory in (Get-ChildItem -LiteralPath $isolated -Directory | Sort-Object Name -Descending)) {
            $executable = Get-ChildItem -LiteralPath $versionDirectory.FullName -Filter "$name.exe" -Recurse -File | Select-Object -First 1
            if ($executable) { $candidates += $executable.FullName }
        }
    }
    @($candidates | Select-Object -Unique)
}
function Get-ToolVersion([string]$path, [string]$name) {
    try {
        $output = @(& $path --version 2>&1)
        $exitCode = $LASTEXITCODE
    } catch { return $null }
    if ($exitCode -ne 0 -or $output.Count -eq 0) { return $null }
    $match = [regex]::Match([string]$output[0], '(\d+\.\d+(?:\.\d+)?)')
    if (-not $match.Success) { return $null }
    try { return [version]$match.Value } catch { return $null }
}
function Save-OfficialArchive([string]$uri, [string]$path, [string]$name) {
    $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
    if ($curl) {
        & $curl.Source --fail --location --silent --show-error --max-time 180 --output $path $uri
        if ($LASTEXITCODE -ne 0) { Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue; throw "Download $name falhou (curl exit $LASTEXITCODE): $uri" }
    } else {
        Invoke-WebRequest -Uri $uri -OutFile $path -UseBasicParsing -TimeoutSec 180
    }
}
function Test-Compatible([version]$version, $spec, [string]$name) {
    if (-not $version) { return $false }
    if ($name -eq 'node') { return $version -eq [version]$script:NodeVersion }
    return Test-KotobaToolCompatibility -Version $version.ToString() -Minimum ([version]$spec.minimumVersion) -MaximumExclusive $(if ($spec.maximumVersionExclusive) { [version]$spec.maximumVersionExclusive } else { $null })
}
function Install-Isolated {
    [CmdletBinding(SupportsShouldProcess=$true)]
    param([string]$name, $spec)
    if ($CheckOnly) { throw "$name incompatível/ausente; execute scripts/resolve-toolchain.ps1 para instalar isoladamente." }
    $version = if ($name -eq 'node') { $script:NodeVersion } else { $spec.preferredVersion }
    $destination = Join-Path $toolsRoot "$name\$version"
    $archiveUri = $spec.archive.Replace('{version}', $version)
    if (-not $PSCmdlet.ShouldProcess($destination, "instalar $name $version isoladamente com hash verificado")) { return $null }
    $archivePath = Join-Path $downloadRoot (Split-Path ([uri]$archiveUri).AbsolutePath -Leaf)
    $archiveValid = $false
    if (Test-Path -LiteralPath $archivePath) {
        $archiveValid = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant() -eq $spec.sha256
        if (-not $archiveValid) { Remove-Item -LiteralPath $archivePath -Force }
    }
    if (-not $archiveValid) {
        Save-KotobaVerifiedArchive -Uri $archiveUri -Destination $archivePath -ExpectedSha256 $spec.sha256 -Download {
            param($uri, $path)
            Save-OfficialArchive -uri $uri -path $path -name $name
        } | Out-Null
    }
    if (-not (Test-Path $destination)) {
        New-Item -ItemType Directory -Force -Path $destination | Out-Null
        Expand-Archive -LiteralPath $archivePath -DestinationPath $destination -Force
    }
    $exeName = if ($name -eq 'cmake') { 'cmake.exe' } elseif ($name -eq 'ninja') { 'ninja.exe' } else { 'node.exe' }
    $exe = if ($name -eq 'cmake') { Get-ChildItem -LiteralPath $destination -Filter $exeName -Recurse | Where-Object FullName -Match '\\bin\\cmake\.exe$' | Select-Object -First 1 } else { Get-ChildItem -LiteralPath $destination -Filter $exeName -Recurse | Select-Object -First 1 }
    if ($exe) {
        $installedVersion = Get-ToolVersion $exe.FullName $name
        if (-not $installedVersion -or $installedVersion -ne [version]$version) { $exe = $null }
    }
    if (-not $exe -and (Test-Path -LiteralPath $destination)) {
        $resolvedRoot = [IO.Path]::GetFullPath($toolsRoot).TrimEnd('\') + '\'
        $resolvedDestination = [IO.Path]::GetFullPath($destination)
        if (-not $resolvedDestination.StartsWith($resolvedRoot, [StringComparison]::OrdinalIgnoreCase)) { throw "Diretório de reparo fora de .tools: $resolvedDestination" }
        Remove-Item -LiteralPath $resolvedDestination -Recurse -Force
        New-Item -ItemType Directory -Force -Path $resolvedDestination | Out-Null
        Expand-Archive -LiteralPath $archivePath -DestinationPath $resolvedDestination -Force
        $exe = if ($name -eq 'cmake') { Get-ChildItem -LiteralPath $destination -Filter $exeName -Recurse | Where-Object FullName -Match '\\bin\\cmake\.exe$' | Select-Object -First 1 } else { Get-ChildItem -LiteralPath $destination -Filter $exeName -Recurse | Select-Object -First 1 }
    }
    if (-not $exe) { throw "Arquivo $name extraído sem executável válido." }
    return $exe.FullName
}

foreach ($name in @('cmake','ninja','node')) {
    $spec = $manifest.tools.$name
    if ($name -eq 'node') {
        $versionFile = Join-Path $root $spec.versionFile
        $script:NodeVersion = (Get-Content -Raw -LiteralPath $versionFile).Trim()
        if ($script:NodeVersion -notmatch '^\d+\.\d+\.\d+$') { throw "Versão inválida em $($spec.versionFile): $script:NodeVersion" }
    }
    $candidateInfo = @()
    foreach ($candidate in (Get-ToolCandidates $name)) {
        $version = Get-ToolVersion $candidate $name
        if ($version) { $candidateInfo += [pscustomobject]@{ Path=$candidate; Version=$version.ToString() } }
    }
    $minimum = if ($name -eq 'node') { [version]'0.0.0' } else { [version]$spec.minimumVersion }
    $maximum = if ($spec.maximumVersionExclusive) { [version]$spec.maximumVersionExclusive } else { $null }
    $preferred = if ($name -eq 'node') { [version]$script:NodeVersion } else { [version]$spec.preferredVersion }
    $exact = if ($name -eq 'node') { [version]$script:NodeVersion } else { $null }
    $decision = Select-KotobaToolCandidate -Candidates $candidateInfo -Minimum $minimum -MaximumExclusive $maximum -Preferred $preferred -ExactVersion $exact
    $selected = if ($decision.Action -eq 'Reuse') { $decision.Path } else { Install-Isolated $name $spec }
    if (-not $selected -and $WhatIfPreference) { $plannedVersion = if ($name -eq 'node') { $script:NodeVersion } else { $spec.preferredVersion }; Write-Host "[WHATIF] Seria instalado $name $plannedVersion isoladamente."; continue }
    $directory = Split-Path -Parent $selected
    $env:PATH = "$directory;$env:PATH"
    if ($env:GITHUB_PATH) { Add-Content -LiteralPath $env:GITHUB_PATH -Value $directory }
    $resolved = [IO.Path]::GetFullPath($selected)
    if (-not (Test-Path -LiteralPath $resolved -PathType Leaf)) { throw "Executável resolvido de $name não existe: $resolved" }
    $resolvedVersion = Get-ToolVersion $resolved $name
    if (-not (Test-Compatible $resolvedVersion $spec $name)) { throw "$name selecionado fora da faixa compatível: $resolvedVersion" }
    Write-Host "[OK] $name $resolvedVersion -> $resolved"
}
$npmBin = Join-Path $env:APPDATA 'npm'
$npmShim = Join-Path $npmBin 'npm.cmd'
if (Test-Path -LiteralPath $npmShim) {
    $env:PATH = "$npmBin;$env:PATH"
    if ($env:GITHUB_PATH) { Add-Content -LiteralPath $env:GITHUB_PATH -Value $npmBin }
    if (-not $SkipNpmCheck) {
        $npmVersionOutput = @(& $npmShim --version 2>&1)
        if ($LASTEXITCODE -ne 0) { throw "Não foi possível validar npm pelo shim local: $($npmVersionOutput -join ' ')" }
        $requiredNpm = ((Get-Content -Raw (Join-Path $root 'package.json') | ConvertFrom-Json).packageManager -replace '^npm@','')
        if ([string]$npmVersionOutput[0] -ne $requiredNpm) { throw "npm $($npmVersionOutput[0]) selecionado em $npmShim; projeto exige $requiredNpm. Execute bootstrap-windows.ps1 -Install." }
        Write-Host "[OK] npm $requiredNpm -> $npmShim"
    }
}
