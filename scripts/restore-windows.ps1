[CmdletBinding(SupportsShouldProcess=$true)]
param([switch]$SkipOptional)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $root 'apps\desktop'
$lockFile = Join-Path $frontend 'package-lock.json'
$modules = Join-Path $frontend 'node_modules'
$lockMarker = Join-Path $modules '.kotobaboy-package-lock.sha256'
$lockHash = (Get-FileHash -LiteralPath $lockFile -Algorithm SHA256).Hash.ToLowerInvariant()

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm nao foi resolvido; execute resolve-toolchain.ps1 primeiro.' }
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { throw 'Cargo nao foi encontrado.' }
if (-not (Get-Command py -ErrorAction SilentlyContinue)) { throw 'Python Launcher nao foi encontrado.' }

$frontendReady = $false
if ((Test-Path $lockMarker) -and (Get-Content -Raw -LiteralPath $lockMarker).Trim() -eq $lockHash -and
    (Test-Path (Join-Path $modules '.bin\ng.cmd')) -and (Test-Path (Join-Path $modules '.bin\tauri.cmd'))) {
    & npm ls --prefix $frontend --depth=0 *> $null
    $frontendReady = $LASTEXITCODE -eq 0
}
if ($frontendReady) {
    Write-Host 'Dependencias npm conferem com package-lock; npm ci ignorado.'
} elseif ($PSCmdlet.ShouldProcess($frontend, 'npm ci usando package-lock')) {
    $activeNodeTasks = @(Get-CimInstance -ClassName Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        $_.Name -eq 'node.exe' -and $_.CommandLine -match '(npm-cli\.js\s+(run|ci)|ng\.js\s+serve|tauri\s+dev|vite(\.js)?\s+--)'
    })
    if ($activeNodeTasks.Count -gt 0) {
        $processIds = ($activeNodeTasks | ForEach-Object ProcessId) -join ', '
        throw "npm ci precisa restaurar node_modules, mas ha processos Node de desenvolvimento ativos (PID $processIds). Pare-os e reexecute o bootstrap."
    }
    & npm ci --prefix $frontend
    if ($LASTEXITCODE -ne 0) { throw "npm ci falhou (exit $LASTEXITCODE)." }
    Set-Content -LiteralPath $lockMarker -Value $lockHash -NoNewline -Encoding ASCII
}

if ($PSCmdlet.ShouldProcess('Cargo registry', 'cargo fetch --locked')) {
    & cargo fetch --locked
    if ($LASTEXITCODE -ne 0) { throw "cargo fetch --locked falhou (exit $LASTEXITCODE)." }
}

$fetchMgba = Join-Path $PSScriptRoot 'fetch-mgba.ps1'
$buildMgba = Join-Path $PSScriptRoot 'build-mgba.ps1'
if ($PSCmdlet.ShouldProcess('Pinned mGBA source', 'restore source and build native core/shim')) {
    & $fetchMgba
    if ($LASTEXITCODE -ne 0) { throw "fetch-mgba.ps1 falhou (exit $LASTEXITCODE)." }
    & $buildMgba -Configuration Release
    if ($LASTEXITCODE -ne 0) { throw "build-mgba.ps1 falhou (exit $LASTEXITCODE)." }
}

$languageDb = Join-Path $env:APPDATA 'com.kotobaboy.desktop\language-data.sqlite3'
$verifyLanguage = Join-Path $root 'tools\verify-language-data.py'
if (Test-Path $languageDb) {
    & py -3.12 $verifyLanguage $languageDb
    if ($LASTEXITCODE -ne 0) { throw "A base de idioma existente falhou na verificacao; preservada sem sobrescrita: $languageDb" }
    Write-Host 'Base linguistica existente verificada; importacao ignorada.'
} else {
    if ($PSCmdlet.ShouldProcess('JMdict/KANJIDIC2', 'download pinned archives and import into user SQLite')) {
        & (Join-Path $PSScriptRoot 'fetch-language-data.ps1')
        if ($LASTEXITCODE -ne 0) { throw "Download dos dados de idioma falhou (exit $LASTEXITCODE)." }
        & py -3.12 (Join-Path $root 'tools\import-language-data.py') --source (Join-Path $root 'data\language') --output $languageDb
        if ($LASTEXITCODE -ne 0) { throw "Importacao linguistica falhou (exit $LASTEXITCODE)." }
        & py -3.12 $verifyLanguage $languageDb
        if ($LASTEXITCODE -ne 0) { throw "A verificacao da base linguistica falhou (exit $LASTEXITCODE)." }
    }
}

if ($SkipOptional) {
    Write-Host 'Provisionamento OCR/modelo ignorado por -SkipOptional.'
} else {
    & (Join-Path $PSScriptRoot 'doctor-ocr.ps1')
    $ocrReady = $LASTEXITCODE -eq 0
    if ($ocrReady) {
        Write-Host 'Ambiente OCR e modelo pinado verificados; instalacao ignorada.'
    } elseif ($PSCmdlet.ShouldProcess('Manga OCR CPU e modelo pinado', 'instalar lock e baixar modelo')) {
        & (Join-Path $PSScriptRoot 'setup-ocr.ps1')
        if ($LASTEXITCODE -ne 0) { throw "setup-ocr.ps1 falhou (exit $LASTEXITCODE)." }
        $previousDisableXet = $env:HF_HUB_DISABLE_XET
        $env:HF_HUB_DISABLE_XET = '1'
        try { & (Join-Path $PSScriptRoot 'fetch-ocr-model.ps1') }
        finally { $env:HF_HUB_DISABLE_XET = $previousDisableXet }
        if ($LASTEXITCODE -ne 0) { throw "fetch-ocr-model.ps1 falhou (exit $LASTEXITCODE)." }
        & (Join-Path $PSScriptRoot 'doctor-ocr.ps1')
        if ($LASTEXITCODE -ne 0) { throw 'Doctor OCR continua com falhas depois do provisionamento.' }
    } else {
        Write-Warning 'OCR nao esta pronto; use -SkipOptional para preparar o restante sem OCR.'
    }
}

Write-Host 'Restauracao local concluida.'
