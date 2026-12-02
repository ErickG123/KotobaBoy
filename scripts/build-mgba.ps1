[CmdletBinding(SupportsShouldProcess=$true)]
param([ValidateSet('Release','Debug')][string]$Configuration = 'Release')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$lock = Get-Content -Raw (Join-Path $root 'native\dependencies.lock.json') | ConvertFrom-Json
$mgba = $lock.dependencies | Where-Object name -eq 'mgba' | Select-Object -First 1
$source = Join-Path $root 'native\dependencies\mgba'
$shim = Join-Path $root 'native\mgba-shim'
$build = Join-Path $root ("native\build\mgba-x64-{0}" -f $Configuration.ToLowerInvariant())

if (-not (Test-Path (Join-Path $source '.git'))) { throw 'Fonte mGBA ausente; execute scripts/fetch-mgba.ps1.' }
$head = (& git -C $source rev-parse HEAD).Trim()
if ($head -ne $mgba.commit) { throw "Fonte mGBA não corresponde ao commit pinado ($head)." }
& (Join-Path $PSScriptRoot 'resolve-toolchain.ps1')
if ($LASTEXITCODE -ne 0) { throw "Resolução de CMake/Ninja falhou (exit $LASTEXITCODE)." }
if (-not (Get-Command cmake -ErrorAction SilentlyContinue)) { throw 'CMake não encontrado no PATH.' }
if (-not (Get-Command ninja -ErrorAction SilentlyContinue)) { throw 'Ninja não encontrado no PATH.' }
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { throw 'Python 3 necessário para gerar as fixtures homebrew.' }
$fixtureGenerator = Join-Path $root 'tools\fixtures\create_homebrew.py'
& python $fixtureGenerator
if ($LASTEXITCODE -ne 0) { throw "Geração das fixtures homebrew falhou (exit $LASTEXITCODE)." }
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
if (-not (Test-Path $vswhere)) { throw 'vswhere.exe não encontrado.' }
$vsResult = @(& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2>&1)
if ($LASTEXITCODE -ne 0) { throw "vswhere falhou ao procurar MSVC x64 (exit $LASTEXITCODE): $($vsResult -join ' ')" }
$vsPath = if ($vsResult.Count -gt 0) { ([string]$vsResult[0]).Trim() } else { '' }
if (-not $vsPath) { throw 'Visual Studio com MSVC x64 não foi encontrado.' }
$vcvars = Join-Path $vsPath 'VC\Auxiliary\Build\vcvars64.bat'
if (-not (Test-Path $vcvars)) { throw "vcvars64.bat ausente em $vsPath." }
if (-not $PSCmdlet.ShouldProcess($build, "configurar e compilar mGBA $($mgba.tag) + shim ($Configuration)")) { return }

New-Item -ItemType Directory -Force -Path $build | Out-Null
$cmakeArgs = @(
    "-S `"$shim`" -B `"$build`" -G Ninja -DCMAKE_MAKE_PROGRAM=`"$((Get-Command ninja).Source)`"",
    "-DCMAKE_BUILD_TYPE=$Configuration -DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreadedDLL",
    '-DLIBMGBA_ONLY=ON -DM_CORE_GB=ON -DM_CORE_GBA=ON -DBUILD_STATIC=ON -DBUILD_SHARED=OFF',
    '-DBUILD_TEST=OFF -DBUILD_SUITE=OFF -DBUILD_SDL=OFF -DBUILD_QT=OFF -DBUILD_LIBRETRO=OFF -DBUILD_PYTHON=OFF',
    "-DMGBA_SOURCE_DIR=`"$source`""
) -join ' '
$buildArgs = "--build `"$build`" --target mgba-shim-smoke --config $Configuration --parallel"
$log = Join-Path $build 'build.log'
$commandLine = "(call `"$vcvars`" >nul && cmake $cmakeArgs && cmake $buildArgs && ctest --test-dir `"$build`" -C $Configuration --output-on-failure) > `"$log`" 2>&1"
& $env:ComSpec /d /c $commandLine
$exitCode = $LASTEXITCODE
if ($exitCode -ne 0) {
    Get-Content -LiteralPath $log | Where-Object { $_ -notmatch 'including file:|incluindo arquivo:' } | Select-Object -Last 80
    throw "Build/smoke mGBA falhou com exit code $exitCode. Log: $log"
}
Get-Content -LiteralPath $log | Where-Object { $_ -notmatch 'including file:|incluindo arquivo:' } | Select-Object -Last 20
Write-Host "Build mGBA/shim e smoke C concluídos: $build"
