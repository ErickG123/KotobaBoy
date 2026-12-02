function Test-KotobaToolCompatibility {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Version,
        [Parameter(Mandatory)][version]$Minimum,
        [version]$MaximumExclusive
    )
    try { $parsed = [version]$Version } catch { return $false }
    if ($parsed -lt $Minimum) { return $false }
    if ($MaximumExclusive -and $parsed -ge $MaximumExclusive) { return $false }
    return $true
}

function Select-KotobaToolCandidate {
    [CmdletBinding()]
    param(
        [object[]]$Candidates = @(),
        [Parameter(Mandatory)][version]$Minimum,
        [version]$MaximumExclusive,
        [Parameter(Mandatory)][version]$Preferred,
        [version]$ExactVersion
    )
    foreach ($candidate in $Candidates) {
        try { $version = [version]$candidate.Version } catch { continue }
        $compatible = if ($ExactVersion) {
            $version -eq $ExactVersion
        } else {
            Test-KotobaToolCompatibility -Version $version.ToString() -Minimum $Minimum -MaximumExclusive $MaximumExclusive
        }
        if ($compatible) {
            return [pscustomobject]@{ Action='Reuse'; Path=[string]$candidate.Path; Version=$version }
        }
    }
    $installVersion = if ($ExactVersion) { $ExactVersion } else { $Preferred }
    return [pscustomobject]@{ Action='InstallIsolated'; Path=$null; Version=$installVersion }
}

function Save-KotobaVerifiedArchive {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Uri,
        [Parameter(Mandatory)][string]$Destination,
        [Parameter(Mandatory)][string]$ExpectedSha256,
        [Parameter(Mandatory)][scriptblock]$Download
    )
    $temporary = "$Destination.download"
    Remove-Item -LiteralPath $temporary -Force -ErrorAction SilentlyContinue
    try {
        & $Download $Uri $temporary
        if (-not (Test-Path -LiteralPath $temporary -PathType Leaf)) { throw 'Download finished without creating an archive.' }
        $actual = (Get-FileHash -LiteralPath $temporary -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actual -ne $ExpectedSha256.ToLowerInvariant()) { throw "SHA-256 mismatch: $actual" }
        Move-Item -LiteralPath $temporary -Destination $Destination -Force
    } catch {
        Remove-Item -LiteralPath $temporary -Force -ErrorAction SilentlyContinue
        throw
    }
    return $Destination
}

Export-ModuleMember -Function Test-KotobaToolCompatibility, Select-KotobaToolCandidate, Save-KotobaVerifiedArchive
