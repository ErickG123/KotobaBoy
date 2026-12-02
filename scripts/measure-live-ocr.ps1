[CmdletBinding()]
param(
    [string]$OcrImage,
    [int]$SampleIntervalMs = 150
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root 'services\ocr-worker\.venv\Scripts\python.exe'
$worker = Join-Path $root 'services\ocr-worker\worker.py'
$model = Join-Path $root 'data\models\manga-ocr-base'
$fixtureGenerator = Join-Path $root 'tools\ocr-benchmark\create_fixtures.py'
$fixtureDirectory = Join-Path $root 'tests\fixtures\ocr-generated'
if (-not $OcrImage) {
    $OcrImage = Join-Path $fixtureDirectory 'question_kanji.png'
}
$tempDirectory = Join-Path $root 'target\ocr-live-temp'

foreach ($requiredPath in @($python, $worker, (Join-Path $model 'pytorch_model.bin'))) {
    if (-not (Test-Path -LiteralPath $requiredPath -PathType Leaf)) {
        throw "Required OCR resource not found: $requiredPath"
    }
}

if (-not (Test-Path -LiteralPath $OcrImage -PathType Leaf)) {
    & $python $fixtureGenerator
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not generate the local Japanese OCR fixtures.'
    }
}
if (-not (Test-Path -LiteralPath $OcrImage -PathType Leaf)) {
    throw "OCR test image not found: $OcrImage"
}

if ($SampleIntervalMs -lt 50 -or $SampleIntervalMs -gt 2000) {
    throw 'SampleIntervalMs must be between 50 and 2000 milliseconds.'
}

New-Item -ItemType Directory -Path $tempDirectory -Force | Out-Null
$env:TEMP = $tempDirectory
$env:TMP = $tempDirectory
$env:KOTOBA_OCR_PYTHON = $python
$env:KOTOBA_OCR_WORKER = $worker
$env:KOTOBA_MANGA_OCR_MODEL = $model
$env:KOTOBA_OCR_TEST_IMAGE = (Resolve-Path -LiteralPath $OcrImage).Path

$testArguments = @(
    'test', '-p', 'kotobaboy-ocr-runtime', '--test', 'live_cancellation',
    '--locked', '--no-run'
)
& cargo @testArguments
if ($LASTEXITCODE -ne 0) {
    throw 'The live OCR/emulation test did not compile.'
}

$testRunId = $PID
$stdout = Join-Path $root "target\live-ocr-$testRunId.stdout.log"
$stderr = Join-Path $root "target\live-ocr-$testRunId.stderr.log"
$trackedNames = @('cargo', 'python')
$baselineIds = [System.Collections.Generic.HashSet[int]]::new()
foreach ($existingProcess in @(Get-Process | Where-Object {
    $trackedNames -contains $_.ProcessName -or $_.ProcessName -like 'live_cancellation*'
})) {
    [void]$baselineIds.Add($existingProcess.Id)
}

$cargoPath = (Get-Command cargo).Source
$testProcess = Start-Process `
    -FilePath $cargoPath `
    -ArgumentList @('test', '-p', 'kotobaboy-ocr-runtime', '--test', 'live_cancellation', '--locked', '--', '--ignored', '--nocapture') `
    -WorkingDirectory $root `
    -PassThru `
    -WindowStyle Hidden `
    -RedirectStandardOutput $stdout `
    -RedirectStandardError $stderr

$peakWorkingSetBytes = 0L
$peakCpuSeconds = 0.0
$sampleCount = 0
while (-not $testProcess.HasExited) {
    $liveProcesses = @(Get-Process | Where-Object {
        (($trackedNames -contains $_.ProcessName) -or $_.ProcessName -like 'live_cancellation*') -and
        (-not $baselineIds.Contains($_.Id) -or $_.Id -eq $testProcess.Id)
    })
    if ($liveProcesses.Count -gt 0) {
        $workingSet = ($liveProcesses | Measure-Object -Property WorkingSet64 -Sum).Sum
        $cpuSeconds = ($liveProcesses | Measure-Object -Property CPU -Sum).Sum
        if ($workingSet -gt $peakWorkingSetBytes) {
            $peakWorkingSetBytes = [long]$workingSet
        }
        if ($cpuSeconds -gt $peakCpuSeconds) {
            $peakCpuSeconds = [double]$cpuSeconds
        }
        $sampleCount += 1
    }
    Start-Sleep -Milliseconds $SampleIntervalMs
}

$testProcess.Refresh()
Write-Output "Process samples: $sampleCount at ${SampleIntervalMs}ms intervals"
Write-Output "Peak sampled cargo/test/Python working set: $([math]::Round($peakWorkingSetBytes / 1MB, 1)) MiB"
Write-Output "Peak sampled cumulative cargo/test/Python CPU time: $([math]::Round($peakCpuSeconds, 2)) s"
Write-Output "Test stdout: $stdout"
Write-Output "Test stderr: $stderr"
$stdoutContent = Get-Content -LiteralPath $stdout -Raw
$stderrContent = Get-Content -LiteralPath $stderr -Raw
Write-Output $stdoutContent
Write-Output $stderrContent

if ($stdoutContent -notmatch 'test result: ok') {
    throw 'Live OCR/emulation test did not report a passing result.'
}
