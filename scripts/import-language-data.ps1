[CmdletBinding()]
param(
    [string]$SourceDirectory = (Join-Path (Split-Path -Parent $PSScriptRoot) 'data/language'),
    [string]$OutputPath = (Join-Path $env:APPDATA 'com.kotobaboy.desktop/language-data.sqlite3')
)

$ErrorActionPreference = 'Stop'
$python = Get-Command python -ErrorAction SilentlyContinue
if (-not $python) { throw 'Python 3 is required. Run npm run doctor first.' }
$scriptPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'tools/import-language-data.py'
& $python.Source $scriptPath --source $SourceDirectory --output $OutputPath
if ($LASTEXITCODE -ne 0) { throw "Language data import failed with exit code $LASTEXITCODE" }
