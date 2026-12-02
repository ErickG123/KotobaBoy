$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$venvPython = Join-Path $root 'services\ocr-worker\.venv\Scripts\python.exe'
$model = Join-Path $root 'data\models\manga-ocr-base'
if (-not (Test-Path $venvPython)) { Write-Host '[PENDENTE] Ambiente OCR ausente. Execute scripts/setup-ocr.ps1.'; exit 1 }
& $venvPython -m pip check
if ($LASTEXITCODE -ne 0) { Write-Host '[ERRO] pip check falhou.'; exit 1 }
& $venvPython -c "import torch, transformers, manga_ocr; print('Python OCR OK; CPU', torch.__version__, 'transformers', transformers.__version__)"
if ($LASTEXITCODE -ne 0) { exit 1 }
if (-not (Test-Path (Join-Path $model 'pytorch_model.bin'))) { Write-Host '[PENDENTE] Modelo ausente; execute scripts/fetch-ocr-model.ps1.'; exit 2 }
Write-Host "[OK] Modelo local presente: $model"
exit 0
