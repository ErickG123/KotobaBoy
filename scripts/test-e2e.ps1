param(
  [ValidateSet('Web', 'Desktop', 'Smoke', 'Visual')]
  [string]$Suite = 'Web'
)

$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$nodeDir = Join-Path $repoRoot '.tools\node\24.18.0\node-v24.18.0-win-x64'
if (Test-Path $nodeDir) {
  $env:PATH = "$nodeDir;$env:PATH"
}

Push-Location $repoRoot
try {
  switch ($Suite) {
    'Smoke' {
      npm run test:e2e:smoke
    }
    'Web' {
      npm run test:e2e:web
    }
    'Visual' {
      npm run test:e2e:visual
    }
    'Desktop' {
      $binRelease = Join-Path $repoRoot 'target\release\kotobaboy-desktop.exe'
      $binDebug = Join-Path $repoRoot 'target\debug\kotobaboy-desktop.exe'
      if (-not (Test-Path $binRelease) -and -not (Test-Path $binDebug) -and -not $env:KOTOBABOY_DESKTOP_BIN) {
        throw "Binario desktop nao encontrado. Execute 'npm run build' antes da suite Desktop."
      }
      npm run test:e2e:desktop
    }
  }
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
