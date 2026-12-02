Describe 'KotobaBoy tool compatibility policy' {
    BeforeAll {
        Import-Module (Join-Path $PSScriptRoot '..\common\toolchain.psm1') -Force
        $script:manifest = Get-Content -Raw (Join-Path $PSScriptRoot '..\..\config\toolchain.json') | ConvertFrom-Json
    }

    It 'reuses the preferred CMake release' {
        (Test-KotobaToolCompatibility '3.27.4' ([version]$script:manifest.tools.cmake.minimumVersion) ([version]$script:manifest.tools.cmake.maximumVersionExclusive)) | Should -Be $true
    }
    It 'reuses newer compatible CMake 3.x versions' {
        (Test-KotobaToolCompatibility '3.31.12' ([version]$script:manifest.tools.cmake.minimumVersion) ([version]$script:manifest.tools.cmake.maximumVersionExclusive)) | Should -Be $true
    }
    It 'rejects CMake 4.x and resolves the installed-runner regression to isolation' {
        (Test-KotobaToolCompatibility '4.5.0' ([version]$script:manifest.tools.cmake.minimumVersion) ([version]$script:manifest.tools.cmake.maximumVersionExclusive)) | Should -Be $false
    }
    It 'reuses newer compatible Ninja releases, including the reported 1.13.2' {
        (Test-KotobaToolCompatibility '1.13.2' ([version]$script:manifest.tools.ninja.minimumVersion) $null) | Should -Be $true
    }
    It 'rejects versions below the declared minimum' {
        (Test-KotobaToolCompatibility '3.24.9' ([version]$script:manifest.tools.cmake.minimumVersion) ([version]$script:manifest.tools.cmake.maximumVersionExclusive)) | Should -Be $false
        (Test-KotobaToolCompatibility '1.9.0' ([version]$script:manifest.tools.ninja.minimumVersion) $null) | Should -Be $false
    }
    It 'rejects malformed version output' {
        (Test-KotobaToolCompatibility 'cmake unknown' ([version]$script:manifest.tools.cmake.minimumVersion) ([version]$script:manifest.tools.cmake.maximumVersionExclusive)) | Should -Be $false
    }
    It 'isolates a missing tool and versions below the minimum' {
        $decision = Select-KotobaToolCandidate -Candidates @() -Minimum '3.25.0' -MaximumExclusive '4.0.0' -Preferred '3.27.4'
        $decision.Action | Should -Be 'InstallIsolated'
        $decision.Version | Should -Be ([version]'3.27.4')
        $decision = Select-KotobaToolCandidate -Candidates @([pscustomobject]@{Path='old';Version='3.24.9'}) -Minimum '3.25.0' -MaximumExclusive '4.0.0' -Preferred '3.27.4'
        $decision.Action | Should -Be 'InstallIsolated'
    }
    It 'isolates a newer incompatible CMake while reusing compatible Ninja 1.13.2' {
        $cmake = Select-KotobaToolCandidate -Candidates @([pscustomobject]@{Path='CMake 4.5';Version='4.5.0'}) -Minimum '3.25.0' -MaximumExclusive '4.0.0' -Preferred '3.27.4'
        $ninja = Select-KotobaToolCandidate -Candidates @([pscustomobject]@{Path='Ninja 1.13';Version='1.13.2'}) -Minimum '1.11.1' -Preferred '1.11.1'
        $cmake.Action | Should -Be 'InstallIsolated'
        $ninja.Action | Should -Be 'Reuse'
        $ninja.Path | Should -Be 'Ninja 1.13'
    }
    It 'selects the first compatible executable from multiple PATH candidates' {
        $decision = Select-KotobaToolCandidate -Candidates @(
            [pscustomobject]@{Path='CMake 4.5';Version='4.5.0'},
            [pscustomobject]@{Path='CMake 3.31';Version='3.31.12'}
        ) -Minimum '3.25.0' -MaximumExclusive '4.0.0' -Preferred '3.27.4'
        $decision.Action | Should -Be 'Reuse'
        $decision.Path | Should -Be 'CMake 3.31'
    }
    It 'requires the exact version for Node.js' {
        $exact = Select-KotobaToolCandidate -Candidates @([pscustomobject]@{Path='Node 24.18';Version='24.18.0'}) -Minimum '0.0.0' -Preferred '24.18.0' -ExactVersion '24.18.0'
        $other = Select-KotobaToolCandidate -Candidates @([pscustomobject]@{Path='Node 24.16';Version='24.16.0'}) -Minimum '0.0.0' -Preferred '24.18.0' -ExactVersion '24.18.0'
        $exact.Action | Should -Be 'Reuse'
        $other.Action | Should -Be 'InstallIsolated'
    }
    It 'writes a verified official archive only after its checksum matches' {
        $destination = Join-Path $TestDrive 'verified.zip'
        $payload = [Text.Encoding]::UTF8.GetBytes('official archive fixture')
        $source = Join-Path $TestDrive 'source.bin'
        [IO.File]::WriteAllBytes($source, $payload)
        $hash = (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
        { Save-KotobaVerifiedArchive -Uri 'https://official.example/archive.zip' -Destination $destination -ExpectedSha256 $hash -Download {
                param($uri, $path)
                [IO.File]::WriteAllBytes($path, [Text.Encoding]::UTF8.GetBytes('official archive fixture'))
            } | Out-Null
        } | Should -Not -Throw
        (Test-Path $destination) | Should -Be $true
        (Test-Path "$destination.download") | Should -Be $false
    }
    It 'removes interrupted or checksum-invalid download files' {
        $destination = Join-Path $TestDrive 'broken.zip'
        { Save-KotobaVerifiedArchive -Uri 'https://official.example/archive.zip' -Destination $destination -ExpectedSha256 ('0' * 64) -Download {
                param($uri, $path)
                [IO.File]::WriteAllBytes($path, [Text.Encoding]::UTF8.GetBytes('partial'))
            } | Out-Null
        } | Should -Throw
        (Test-Path "$destination.download") | Should -Be $false
        { Save-KotobaVerifiedArchive -Uri 'https://official.example/archive.zip' -Destination $destination -ExpectedSha256 ('0' * 64) -Download {
                param($uri, $path)
                throw 'download interrupted fixture'
            } | Out-Null
        } | Should -Throw
        (Test-Path "$destination.download") | Should -Be $false
        (Test-Path $destination) | Should -Be $false
    }
}
