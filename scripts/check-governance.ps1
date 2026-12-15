$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$nodeDir = Join-Path $repoRoot '.tools\node\24.18.0\node-v24.18.0-win-x64'
if (Test-Path $nodeDir) {
  $env:PATH = "$nodeDir;$env:PATH"
}

Push-Location $repoRoot
try {
  node scripts/check-governance.mjs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  node scripts/validate-consolidation.mjs
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
