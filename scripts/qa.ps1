param(
  [ValidateSet('Web', 'Desktop', 'Native', 'Visual', 'Performance', 'Upgrade', 'Security', 'LocalRom', 'LocalRomPerformance')]
  [string]$Suite = 'Web'
)

$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$nodeDir = Join-Path $repoRoot '.tools\node\24.18.0\node-v24.18.0-win-x64'
$cmakeDir = Join-Path $repoRoot '.tools\cmake\3.27.4\cmake-3.27.4-windows-x64\bin'
$ninjaDir = Join-Path $repoRoot '.tools\ninja\1.11.1'
foreach ($tool in @($nodeDir, $cmakeDir, $ninjaDir)) {
  if (Test-Path $tool) {
    $env:PATH = "$tool;$env:PATH"
  }
}

Push-Location $repoRoot
try {
  switch ($Suite) {
    'Web' {
      npm run test:e2e:web
    }
    'Desktop' {
      npm run test:e2e:desktop
    }
    'Visual' {
      npm run test:e2e:visual
    }
    'Performance' {
      cargo run --release --locked -p emulator-runtime --example benchmark
    }
    'LocalRom' {
      $env:KOTOBABOY_ENABLE_LOCAL_ROM_TESTS = '1'
      npm --prefix apps/desktop run test:e2e:local-rom
    }
    'LocalRomPerformance' {
      $env:KOTOBABOY_ENABLE_LOCAL_ROM_TESTS = '1'
      npm --prefix apps/desktop run test:e2e:local-rom:performance
    }
    'Native' {
      npm run rust:fmt
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run rust:clippy
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run rust:test
    }
    'Upgrade' {
      cargo test -p kotobaboy-storage --locked
    }
    'Security' {
      node scripts/check-governance.mjs
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      node scripts/validate-consolidation.mjs
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run check:architecture
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run lint
    }
  }
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
