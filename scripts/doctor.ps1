[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$script:Failures = 0

function Show-Check {
    param([string]$Name, [bool]$Required, [string]$Detail, [bool]$Ok)
    $kind = if ($Required) { 'obrigatório' } else { 'opcional' }
    $state = if ($Ok) { 'OK' } else { 'AUSENTE' }
    Write-Host ('[{0}] {1} ({2}): {3}' -f $state, $Name, $kind, $Detail)
    if ($Required -and -not $Ok) { $script:Failures++ }
}

function Get-VersionOutput {
    param([string]$Command, [string[]]$Arguments)
    $cmd = Get-Command $Command -ErrorAction SilentlyContinue
    if (-not $cmd) { return $null }
    try { return (& $cmd.Source @Arguments 2>&1 | Select-Object -First 1).ToString() } catch { return "erro: $($_.Exception.Message)" }
}

$arch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString()
Show-Check 'Windows x64' $true "arquitetura=$arch" ($env:OS -eq 'Windows_NT' -and $arch -eq 'X64')

$checks = @(
    @{ Name='Git'; Cmd='git'; Args=@('--version'); Required=$true },
    @{ Name='Node.js'; Cmd='node'; Args=@('--version'); Required=$true; Expected='^v24\.18\.0$' },
    @{ Name='npm'; Cmd='npm'; Args=@('--version'); Required=$true; Expected='^11\.5\.2$' },
    @{ Name='Rust stable MSVC'; Cmd='rustc'; Args=@('--version','--verbose'); Required=$true; Expected='^rustc 1\.98\.1 ' },
    @{ Name='Cargo stable'; Cmd='cargo'; Args=@('--version'); Required=$true; Expected='^cargo 1\.98\.1 ' },
    @{ Name='CMake'; Cmd='cmake'; Args=@('--version'); Required=$true; Expected='^cmake version 3\.27\.4$' },
    @{ Name='Ninja'; Cmd='ninja'; Args=@('--version'); Required=$true; Expected='^1\.11\.1$' },
    @{ Name='Python'; Cmd='py'; Args=@('-0p'); Required=$false },
    @{ Name='winget'; Cmd='winget'; Args=@('--version'); Required=$false }
)
foreach ($item in $checks) {
    $version = Get-VersionOutput $item.Cmd $item.Args
    $detail = if ($version) { $version } else { 'não localizado' }
    $ok = [bool]$version
    if ($ok -and $item.Expected) { $ok = $version -match $item.Expected }
    if ($version -and $item.Expected -and -not $ok) { $detail = "$detail (esperado $($item.Expected))" }
    Show-Check $item.Name $item.Required $detail $ok
}

$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
if (Test-Path $vswhere) {
    $vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    $cl = if ($vs) { Get-ChildItem (Join-Path $vs 'VC\Tools\MSVC') -Filter cl.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1 }
    $detail = if ($cl) { $cl.FullName } else { 'Visual Studio sem componente VC tools' }
    Show-Check 'MSVC x64' $true $detail ([bool]$cl)
} else { Show-Check 'MSVC x64' $true 'vswhere.exe não encontrado' $false }

$sdkInclude = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\Include'
$sdkLib = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\Lib'
$sdk = (Test-Path $sdkInclude) -and (Test-Path $sdkLib) -and ((Get-ChildItem $sdkInclude -Directory -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0)
if ($sdk) { $detail = $sdkInclude } else { $detail = 'headers/libs do Windows SDK não localizados' }
Show-Check 'Windows SDK' $true $detail $sdk

$wv = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\*' -ErrorAction SilentlyContinue | Where-Object { $_.name -match 'WebView2 Runtime' } | Select-Object -First 1
if ($wv -and $wv.pv) { $detail = $wv.pv } else { $detail = 'não encontrado no EdgeUpdate' }
Show-Check 'WebView2 Runtime' $true $detail ([bool]$wv)

$drive = Get-PSDrive -Name ([IO.Path]::GetPathRoot($PSScriptRoot).TrimEnd(':\')) -ErrorAction SilentlyContinue
if ($drive) { Show-Check 'Espaço livre' $false ("{0:N1} GiB" -f ($drive.Free / 1GB)) ($drive.Free -gt 10GB) }

Write-Host ("Resumo: {0} requisito(s) obrigatório(s) ausente(s)." -f $script:Failures)
if ($script:Failures -gt 0) { exit 1 }
exit 0
