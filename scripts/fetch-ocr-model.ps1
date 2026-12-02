[CmdletBinding(SupportsShouldProcess=$true)]
param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root 'services\ocr-worker\.venv\Scripts\python.exe'
if (-not (Test-Path $python)) { throw 'Execute scripts/setup-ocr.ps1 primeiro.' }
$env:HF_HUB_DISABLE_TELEMETRY = '1'
$env:HF_HUB_DISABLE_IMPLICIT_TOKEN = '1'
if ($PSCmdlet.ShouldProcess('data/models/manga-ocr-base', 'baixar modelo pinado do Hugging Face')) {
    & $python (Join-Path $root 'services\ocr-worker\fetch_model.py')
    if ($LASTEXITCODE -ne 0) { throw "Download/verificação do modelo OCR falhou (exit $LASTEXITCODE)." }
}
