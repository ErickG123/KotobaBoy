[CmdletBinding(SupportsShouldProcess=$true)]
param([switch]$Install)

$ErrorActionPreference = 'Stop'
$nodeVersion = '24.18.0'
$nodeMsiSha256 = 'e30cd4ca15529583afe0efc978f1ae3ab3a93c2400c222d0752d17900552ebb3'
$doctor = Join-Path $PSScriptRoot 'doctor.ps1'
Write-Host 'KotobaBoy Windows bootstrap (x64).'
if (-not $Install) {
    Write-Host 'Modo check: nenhuma instalação será feita. Use -Install para solicitar instalação via winget.'
    & $doctor
    exit $LASTEXITCODE
}

if ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString() -ne 'X64') {
    throw 'Este bootstrap foi definido para Windows x64.'
}
$winget = Get-Command winget -ErrorAction SilentlyContinue
if (-not $winget) { throw 'winget não encontrado. Instale/atualize App Installer pela Microsoft Store e reabra o terminal.' }

# Instalações de workloads MSVC/Windows SDK são realizadas pelo Visual Studio Installer.
# Os demais IDs são explícitos; winget preserva pacotes já instalados.
$packages = @(
    @{ Id='Git.Git'; Name='Git'; Command='git' },
    @{ Id='Rustlang.Rustup'; Name='Rustup'; Command='rustup' },
    @{ Id='Kitware.CMake'; Name='CMake'; Command='cmake'; Version='3.27.4'; Expected='^cmake version 3\.27\.4$' },
    @{ Id='Ninja-build.Ninja'; Name='Ninja'; Command='ninja'; Version='1.11.1'; Expected='^1\.11\.1$' },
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
    if ($packageListed -or $commandInstalled -or $webViewInstalled) {
        Write-Host "$($package.Name) já está instalado; ignorando."
        continue
    }
    if ($PSCmdlet.ShouldProcess($package.Name, "winget install --id $($package.Id) --exact")) {
        $installArgs = @('install','--id',$package.Id,'--exact','--source','winget','--accept-source-agreements','--accept-package-agreements')
        if ($package.Version) { $installArgs += @('--version',$package.Version,'--force') }
        & winget @installArgs
        if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar $($package.Id), exit code $LASTEXITCODE." }
    }
}
$existingNode = Get-Command node -ErrorAction SilentlyContinue
$nodeIsPinned = $false
if ($existingNode) { $nodeIsPinned = ((& $existingNode.Source --version).Trim() -eq "v$nodeVersion") }
if (-not $nodeIsPinned -and $PSCmdlet.ShouldProcess("Node.js $nodeVersion x64", 'baixar MSI oficial, validar SHA-256 e instalar')) {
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
    if ((Test-Path $newPath) -and (($env:PATH -split ';') -notcontains $newPath)) { $env:PATH = "$newPath;$env:PATH" }
}
if ((Get-Command npm -ErrorAction SilentlyContinue) -and ((& npm --version).Trim() -ne '11.5.2') -and $PSCmdlet.ShouldProcess('npm 11.5.2', 'npm install --global npm@11.5.2')) {
    & npm install --global npm@11.5.2
    if ($LASTEXITCODE -ne 0) { throw "Falha ao fixar npm 11.5.2, exit code $LASTEXITCODE." }
}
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
$hasMsvc = $false
if (Test-Path $vswhere) {
    $vsPath = (& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath | Select-Object -First 1)
    if ($vsPath) { $hasMsvc = Test-Path (Join-Path $vsPath 'VC\Auxiliary\Build\vcvars64.bat') }
}
if (-not $hasMsvc -and $PSCmdlet.ShouldProcess('Visual Studio Build Tools C++', 'winget install com workload Desktop development with C++')) {
    & winget install --id Microsoft.VisualStudio.2022.BuildTools --exact --source winget --override '--wait --quiet --add Microsoft.VisualStudio.Workload.NativeDesktop --includeRecommended' --accept-source-agreements --accept-package-agreements
    if ($LASTEXITCODE -ne 0) { throw "Instalação do Visual Studio Build Tools falhou, exit code $LASTEXITCODE." }
    $hasMsvc = $true
}
$sdkInclude = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\Include'
$hasSdk = (Test-Path $sdkInclude) -and ((Get-ChildItem $sdkInclude -Directory -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0)
if (-not $hasMsvc -or -not $hasSdk) { Write-Warning 'Instale o workload Desktop development with C++ e/ou Windows SDK pelo Visual Studio Installer. Reabra o terminal após alteração.' }
$previousWhatIf = $WhatIfPreference
$WhatIfPreference = $false
try { & $doctor } finally { $WhatIfPreference = $previousWhatIf }
exit $LASTEXITCODE
