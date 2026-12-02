[CmdletBinding(SupportsShouldProcess=$true)]
param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$service = Join-Path $root 'services\ocr-worker'
$venv = Join-Path $service '.venv'
$python = Join-Path $venv 'Scripts\python.exe'
$systemPython = Get-Command py -ErrorAction SilentlyContinue
if (-not $systemPython) { throw 'Instale Python 3.12 x64 pelo instalador oficial e reexecute este script.' }
$pythonInfo = & py -3.12 -c "import platform,sys; print(platform.architecture()[0],sys.version_info[:2])"
if ($LASTEXITCODE -ne 0 -or $pythonInfo -notmatch '64bit \(3, 12\)') { throw "Python 3.12 x64 necessário; detectado: $pythonInfo" }
if (-not (Test-Path $python)) {
    if ($PSCmdlet.ShouldProcess($venv, 'criar ambiente virtual local isolado')) {
        & py -3.12 -m venv $venv
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar venv do OCR.' }
    } else { return }
}
if ($PSCmdlet.ShouldProcess($venv, 'instalar lock CPU-only do OCR')) {
    & $python -m pip install --disable-pip-version-check --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple -r (Join-Path $service 'requirements.lock')
    if ($LASTEXITCODE -ne 0) { throw "Instalação OCR falhou, exit code $LASTEXITCODE." }
    & $python -m pip check
    if ($LASTEXITCODE -ne 0) { throw 'pip check detectou dependências incompatíveis.' }
    & $python -c "import torch, transformers, manga_ocr; assert torch.version.cuda is None; print('OCR imports OK; CPU torch', torch.__version__, 'transformers', transformers.__version__)"
    if ($LASTEXITCODE -ne 0) { throw 'Smoke imports do OCR falhou.' }
}
