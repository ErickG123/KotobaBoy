[CmdletBinding(SupportsShouldProcess=$true)]
param([switch]$Install, [switch]$SkipOptional)

$ErrorActionPreference = 'Stop'
$nodeVersion = '24.18.0'
$nodeMsiSha256 = 'e30cd4ca15529583afe0efc978f1ae3ab3a93c2400c222d0752d17900552ebb3'
$doctor = Join-Path $PSScriptRoot 'doctor.ps1'
$resolver = Join-Path $PSScriptRoot 'resolve-toolchain.ps1'
Write-Host 'KotobaBoy Windows bootstrap (x64).'
if (-not $Install) {
    Write-Host 'Modo check: nenhuma instalação será feita. Use -Install para solicitar instalação via winget.'
    & $doctor
    exit $LASTEXITCODE
}

if ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString() -ne 'X64') {
    throw 'Este bootstrap foi definido para Windows x64.'
}
$isAdministrator = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$winget = Get-Command winget -ErrorAction SilentlyContinue
if (-not $winget) { throw 'winget não encontrado. Instale/atualize App Installer pela Microsoft Store e reabra o terminal.' }

# Instalações de workloads MSVC/Windows SDK são realizadas pelo Visual Studio Installer.
# Os demais IDs são explícitos; winget preserva pacotes já instalados.
$packages = @(
    @{ Id='Git.Git'; Name='Git'; Command='git' },
    @{ Id='Rustlang.Rustup'; Name='Rustup'; Command='rustup' },
    @{ Id='Python.Python.3.12'; Name='Python 3.12 x64'; Scope='user' },
    @{ Id='Microsoft.WindowsSDK.10.0.26100'; Name='Windows SDK 10.0.26100' },
    @{ Id='Microsoft.EdgeWebView2Runtime'; Name='WebView2 Evergreen Runtime' }
)
foreach ($package in $packages) {
    $installed = & winget list --id $package.Id --exact --accept-source-agreements 2>$null
    $commandInstalled = $false
    if ($package.Command) {
        $installedCommand = Get-Command $package.Command -ErrorAction SilentlyContinue
        if ($installedCommand) {
            $installedVersion = (& $installedCommand.Source --version 2>&1 | Select-Object -First 1).ToString().Trim()
            $commandInstalled = $installedVersion -match $package.Expected
            if (-not $commandInstalled) { Write-Host "$($package.Name) encontrado na versao '$installedVersion'; esperado $($package.Version)." }
        }
    }
    $webViewInstalled = $false
    if ($package.Id -eq 'Microsoft.EdgeWebView2Runtime') {
        $webViewInstalled = [bool](Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\*' -ErrorAction SilentlyContinue | Where-Object { $_.name -match 'WebView2 Runtime' -and $_.pv } | Select-Object -First 1)
    }
    $packageListed = -not $package.Command -and ($LASTEXITCODE -eq 0 -and $installed -match [regex]::Escape($package.Id))
    if ($package.Id -eq 'Microsoft.WindowsSDK.10.0.26100') {
        $sdkRoot = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10'
        $packageListed = (Test-Path (Join-Path $sdkRoot 'Include\10.0.26100.0')) -and (Test-Path (Join-Path $sdkRoot 'Lib\10.0.26100.0'))
    }
    if ($packageListed -or $commandInstalled -or $webViewInstalled) {
        Write-Host "$($package.Name) já está instalado; ignorando."
        continue
    }
    if ($PSCmdlet.ShouldProcess($package.Name, "winget install --id $($package.Id) --exact")) {
        $installArgs = @('install','--id',$package.Id,'--exact','--source','winget','--accept-source-agreements','--accept-package-agreements')
        if ($package.Version) { $installArgs += @('--version',$package.Version) }
        if ($package.Scope) { $installArgs += @('--scope',$package.Scope) }
        & winget @installArgs
        if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar $($package.Id), exit code $LASTEXITCODE." }
    }
}
& $resolver -SkipNpmCheck
if ($LASTEXITCODE -ne 0) { throw "Resolução isolada de Node.js/CMake/Ninja falhou (exit $LASTEXITCODE)." }
$existingNode = Get-Command node -ErrorAction SilentlyContinue
$nodeIsPinned = $false
if ($existingNode) { $nodeIsPinned = ((& $existingNode.Source --version).Trim() -eq "v$nodeVersion") }
if (-not $nodeIsPinned -and $PSCmdlet.ShouldProcess("Node.js $nodeVersion x64", 'baixar MSI oficial, validar SHA-256 e instalar')) {
    if (-not $isAdministrator) { throw 'Instalar Node.js via MSI requer elevação. Abra PowerShell como administrador e execute ./scripts/bootstrap-windows.ps1 -Install.' }
    $nodeMsi = Join-Path $env:TEMP "node-v$nodeVersion-x64.msi"
    $nodeUri = "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-x64.msi"
    Invoke-WebRequest -Uri $nodeUri -OutFile $nodeMsi -UseBasicParsing
    $actualHash = (Get-FileHash -LiteralPath $nodeMsi -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualHash -ne $nodeMsiSha256) { throw "SHA-256 do MSI Node.js divergiu: $actualHash" }
    $signature = Get-AuthenticodeSignature -FilePath $nodeMsi
    if ($signature.Status -ne 'Valid') { throw "Assinatura do MSI Node.js inválida: $($signature.Status)" }
    $process = Start-Process -FilePath "$env:SystemRoot\System32\msiexec.exe" -ArgumentList @('/i', "`"$nodeMsi`"", '/qn', '/norestart') -Wait -PassThru
    if ($process.ExitCode -notin @(0, 3010)) { throw "Instalação do Node.js falhou (exit $($process.ExitCode))." }
}
$nodeDir = Join-Path $env:ProgramFiles 'nodejs'
$cargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
foreach ($newPath in @($nodeDir, $cargoBin)) {
    if ((Test-Path $newPath) -and (($env:PATH -split ';') -notcontains $newPath)) { $env:PATH = "$env:PATH;$newPath" }
}
if ((Get-Command npm -ErrorAction SilentlyContinue) -and ((& npm --version).Trim() -ne '11.5.2') -and $PSCmdlet.ShouldProcess('npm 11.5.2', 'npm install --global npm@11.5.2')) {
    & npm install --global npm@11.5.2
    if ($LASTEXITCODE -ne 0) { throw "Falha ao fixar npm 11.5.2, exit code $LASTEXITCODE." }
}
& $resolver
if ($LASTEXITCODE -ne 0) { throw "Resolução de Node.js/CMake/Ninja falhou (exit $LASTEXITCODE)." }
$rustup = Get-Command rustup -ErrorAction SilentlyContinue
$rustupPath = if ($rustup) { $rustup.Source } else { Join-Path $cargoBin 'rustup.exe' }
if (Test-Path $rustupPath) {
    $installedToolchains = & $rustupPath toolchain list
    if ($installedToolchains -match '1\.98\.1-x86_64-pc-windows-msvc') {
        Write-Host 'Rust 1.98.1 MSVC já está instalado; ignorando.'
    } elseif ($PSCmdlet.ShouldProcess('Rust 1.98.1 MSVC', 'rustup toolchain install 1.98.1-x86_64-pc-windows-msvc --component rustfmt --component clippy')) {
        & $rustupPath toolchain install 1.98.1-x86_64-pc-windows-msvc --component rustfmt --component clippy
        if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar Rust stable fixado, exit code $LASTEXITCODE." }
    }
} elseif ($WhatIfPreference) {
    $PSCmdlet.ShouldProcess('Rust 1.98.1 MSVC', 'rustup toolchain install 1.98.1-x86_64-pc-windows-msvc --component rustfmt --component clippy') | Out-Null
} else {
    throw 'rustup.exe ausente após o bootstrap. Reabra o terminal e execute o doctor.'
}
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$vsInstaller = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\setup.exe'
$hasMsvc = $false
$vsPath = ''
$channelId = ''
if (Test-Path $vswhere) {
    $instancesJson = (& $vswhere -all -products '*' -format json) -join "`n"
    if ($LASTEXITCODE -ne 0) { throw "vswhere falhou ao enumerar instancias (exit $LASTEXITCODE)." }
    $instances = ConvertFrom-Json -InputObject $instancesJson
    $instances = @($instances | Where-Object { $_.productId -match '^Microsoft\.VisualStudio\.Product\.(BuildTools|Community|Professional|Enterprise)$' })
    $eligibleInstance = $instances | Sort-Object installationVersion -Descending | Select-Object -First 1
    if ($eligibleInstance) {
        $vsPath = [string]$eligibleInstance.installationPath
        $channelId = [string]$eligibleInstance.channelId
        $componentPaths = @(& $vswhere -all -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath)
        if ($LASTEXITCODE -ne 0) { throw "vswhere falhou ao procurar VC Tools x64 (exit $LASTEXITCODE)." }
        $hasMsvc = ($componentPaths -contains $vsPath) -and (Test-Path (Join-Path $vsPath 'VC\Auxiliary\Build\vcvars64.bat'))
    }
}
if (-not $hasMsvc -and $PSCmdlet.ShouldProcess('Visual Studio Build Tools C++', 'winget install com workload Desktop development with C++')) {
    if (-not $isAdministrator) { throw 'Visual Studio Build Tools requer instalação elevada. Abra Visual Studio Installer como administrador e adicione Microsoft.VisualStudio.Workload.NativeDesktop.' }
    if ($vsPath -and (Test-Path $vsInstaller)) {
        if (-not $channelId) { throw "Visual Studio Installer nao informou channelId para a instancia $vsPath." }
        Write-Host 'Instancia Build Tools encontrada sem VC x64; abrindo o Visual Studio Installer para adicionar o workload.'
        $arguments = @('modify', '--installPath', "`"$vsPath`"", '--channelId', $channelId,
            '--add', 'Microsoft.VisualStudio.Workload.NativeDesktop', '--includeRecommended')
        $installerProcess = Start-Process -FilePath $vsInstaller -ArgumentList $arguments -Wait -PassThru
        if ($installerProcess.ExitCode -ne 0) { throw "Visual Studio Installer terminou com exit code $($installerProcess.ExitCode)." }
    } else {
        & winget install --id Microsoft.VisualStudio.2022.BuildTools --exact --source winget --override '--wait --quiet --add Microsoft.VisualStudio.Workload.NativeDesktop --includeRecommended' --accept-source-agreements --accept-package-agreements
        if ($LASTEXITCODE -ne 0) { throw "Instalação do Visual Studio Build Tools falhou, exit code $LASTEXITCODE." }
    }
    $vsPath = (& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath | Select-Object -First 1)
    $hasMsvc = [bool]$vsPath -and (Test-Path (Join-Path $vsPath 'VC\Auxiliary\Build\vcvars64.bat'))
    if (-not $hasMsvc) { throw 'Visual Studio Installer terminou sem MSVC x64/vcvars64. Confira se o workload foi aplicado e reinicie se solicitado.' }
}
$sdkInclude = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\Include'
$hasSdk = (Test-Path $sdkInclude) -and ((Get-ChildItem $sdkInclude -Directory -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0)
if (-not $hasMsvc -or -not $hasSdk) { Write-Warning 'Instale o workload Desktop development with C++ e/ou Windows SDK pelo Visual Studio Installer. Reabra o terminal após alteração.' }
$restore = Join-Path $PSScriptRoot 'restore-windows.ps1'
if ($PSCmdlet.ShouldProcess('KotobaBoy workspace', 'restaurar npm/Cargo/mGBA, idioma e OCR opcional')) {
    if ($SkipOptional) { & $restore -SkipOptional } else { & $restore }
    if (-not $?) { throw 'A restauração de dependências/ativos do projeto falhou.' }
}
$previousWhatIf = $WhatIfPreference
$WhatIfPreference = $false
try { & $doctor } finally { $WhatIfPreference = $previousWhatIf }
exit $LASTEXITCODE
