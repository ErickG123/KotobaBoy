[CmdletBinding(SupportsShouldProcess=$true)]
param()

$ErrorActionPreference = 'Stop'
$lockFile = Join-Path $PSScriptRoot '..\native\dependencies.lock.json'
$lock = Get-Content -Raw -LiteralPath $lockFile | ConvertFrom-Json
$dependency = $lock.dependencies | Where-Object name -eq 'mgba' | Select-Object -First 1
if (-not $dependency) { throw 'mGBA não consta em native/dependencies.lock.json.' }
$destination = Join-Path $PSScriptRoot '..\native\dependencies\mgba'

if (Test-Path (Join-Path $destination '.git')) {
    $head = (& git -C $destination rev-parse HEAD).Trim()
    if ($head -eq $dependency.commit) {
        Write-Host "mGBA $($dependency.tag) já está fixado no commit $head."
        exit 0
    }
    throw "Existe checkout mGBA diferente ($head). Preserve-o e reconcilie manualmente; não será sobrescrito."
}
if (Test-Path $destination) { throw "Destino existe sem metadados Git: $destination. Não será sobrescrito." }

if ($PSCmdlet.ShouldProcess($destination, "clonar $($dependency.repository) e fixar $($dependency.commit)")) {
    & git clone --filter=blob:none --no-checkout $dependency.repository $destination
    if ($LASTEXITCODE -ne 0) { throw "git clone falhou (exit $LASTEXITCODE)." }
    & git -C $destination checkout --detach $dependency.commit
    if ($LASTEXITCODE -ne 0) { throw "checkout do commit fixado falhou (exit $LASTEXITCODE)." }
    $actual = (& git -C $destination rev-parse HEAD).Trim()
    if ($actual -ne $dependency.commit) { throw "Commit divergente: esperado $($dependency.commit), recebido $actual." }
    Write-Host "mGBA $($dependency.tag) fixado: $actual"
}
