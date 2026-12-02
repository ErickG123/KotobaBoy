$ErrorActionPreference = 'Continue'
Write-Host 'KotobaBoy CI runner diagnostic (no environment values or credentials are printed).'
Write-Host ("OS={0}; architecture={1}; PowerShell={2}; runner-image={3}/{4}" -f [System.Runtime.InteropServices.RuntimeInformation]::OSDescription, [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture, $PSVersionTable.PSVersion, $env:ImageOS, $env:ImageVersion)
foreach ($tool in @(
    @{ Name='git'; Args=@('--version') }, @{ Name='node'; Args=@('--version') }, @{ Name='npm'; Args=@('--version') },
    @{ Name='rustc'; Args=@('--version') }, @{ Name='cargo'; Args=@('--version') }, @{ Name='cmake'; Args=@('--version') },
    @{ Name='ninja'; Args=@('--version') }, @{ Name='python'; Args=@('--version') }, @{ Name='py'; Args=@('-3.12','--version') }
)) {
    $commands = @(Get-Command $tool.Name -All -ErrorAction SilentlyContinue | Where-Object { $_.CommandType -eq 'Application' -and $_.Source -match '\.(exe|cmd|bat)$' })
    if ($tool.Name -in @('cmake','ninja')) {
        $isolatedRoot = Join-Path $PSScriptRoot "..\.tools\$($tool.Name)"
        if (Test-Path $isolatedRoot) { $commands += @(Get-ChildItem -LiteralPath $isolatedRoot -Filter "$($tool.Name).exe" -Recurse -File | ForEach-Object { [pscustomobject]@{Source=$_.FullName} }) }
    }
    $commands = @($commands | Select-Object -Unique -First 8)
    if (-not $commands) { Write-Host ("{0}: MISSING" -f $tool.Name); continue }
    foreach ($command in $commands) {
        try { $version = (& $command.Source @($tool.Args) 2>&1 | Out-String).Trim() -split "`r?`n" | Select-Object -First 1 }
        catch { $version = "ERROR: $($_.Exception.Message)" }
        Write-Host ("{0}: {1} [{2}]" -f $tool.Name, $version, $command.Source)
    }
}
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
if (Test-Path $vswhere) {
    $vsPath = (& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath | Select-Object -First 1)
    Write-Host ("MSVC installation: {0}" -f $(if ($vsPath) { $vsPath } else { 'MISSING' }))
    foreach ($name in @('cl.exe','link.exe','lib.exe','rc.exe')) {
        $found = Get-Command $name -ErrorAction SilentlyContinue
        Write-Host ("{0}: {1}" -f $name, $(if ($found) { $found.Source } else { 'not on PATH (vcvars may not be active)' }))
    }
} else { Write-Host 'vswhere: MISSING' }
$sdk = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\Include'
if (Test-Path $sdk) { Write-Host ("Windows SDK versions: {0}" -f ((Get-ChildItem $sdk -Directory | Select-Object -ExpandProperty Name) -join ', ')) } else { Write-Host 'Windows SDK: MISSING' }
Write-Host ("Windows SDK selected by environment: {0}" -f $(if ($env:WindowsSDKVersion) { $env:WindowsSDKVersion } else { 'not set' }))
