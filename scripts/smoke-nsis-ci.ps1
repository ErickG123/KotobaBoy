[CmdletBinding()]
param([Parameter(Mandatory = $true)][string]$InstallerPath)

$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or -not $env:RUNNER_TEMP) {
    throw 'Este smoke e restrito a um runner GitHub Actions efemero.'
}

$installer = (Resolve-Path -LiteralPath $InstallerPath).Path
$installRoot = Join-Path $env:RUNNER_TEMP "KotobaBoy NSIS Smoke $PID"
$executable = Join-Path $installRoot 'kotobaboy-desktop.exe'
$notice = Join-Path $installRoot 'third-party\THIRD_PARTY_NOTICES.md'
$appDataRoot = Join-Path $env:APPDATA 'com.kotobaboy.desktop'
$database = Join-Path $appDataRoot 'kotobaboy.sqlite3'
$languageDatabase = Join-Path $appDataRoot 'language-data.sqlite3'
$appProcess = $null

Write-Host "Installing x64 NSIS package into isolated path: $installRoot"
$installerProcess = Start-Process -FilePath $installer -ArgumentList @('/S', "/D=$installRoot") -WindowStyle Hidden -Wait -PassThru
if ($installerProcess.ExitCode -ne 0) { throw "NSIS installation failed with exit code $($installerProcess.ExitCode)." }
if (-not (Test-Path -LiteralPath $executable)) { throw "Installed executable is missing: $executable" }
if (-not (Test-Path -LiteralPath $notice)) { throw "Third-party notices are missing: $notice" }
if (-not (Test-Path -LiteralPath $languageDatabase)) { throw "Imported language database is missing from app data: $languageDatabase" }

try {
    $appProcess = Start-Process -FilePath $executable -WorkingDirectory $installRoot -WindowStyle Hidden -PassThru
    $startupDeadline = (Get-Date).AddSeconds(30)
    $databaseReady = $false
    while (-not $databaseReady -and (Get-Date) -lt $startupDeadline) {
        $appProcess.Refresh()
        if ($appProcess.HasExited) { throw "Installed app exited during startup (exit $($appProcess.ExitCode))." }
        if (Test-Path -LiteralPath $database) {
            $schemaVersion = & python -c "import sqlite3,sys; c=sqlite3.connect(sys.argv[1], timeout=1); print(c.execute('PRAGMA user_version').fetchone()[0]); c.close()" $database 2>$null
            $databaseReady = $LASTEXITCODE -eq 0 -and "$schemaVersion".Trim() -eq '31'
        }
        if (-not $databaseReady) { Start-Sleep -Milliseconds 500 }
    }
    $appProcess.Refresh()
    if ($appProcess.HasExited) { throw "Installed app exited during startup (exit $($appProcess.ExitCode))." }
    if (-not $databaseReady) { throw "App database schema v31 was not initialized within 30 seconds: $database" }

    $env:KOTOBA_SMOKE_DATABASE = $database
      $verifyDatabase = "import os,sqlite3,pathlib; p=pathlib.Path(os.environ['KOTOBA_SMOKE_DATABASE']); assert p.is_file(); c=sqlite3.connect(str(p), timeout=5); v=c.execute('PRAGMA user_version').fetchone()[0]; d={r[1] for r in c.execute('PRAGMA table_info(dialogs)')}; t={r[1] for r in c.execute('PRAGMA table_info(translations)')}; l={r[1] for r in c.execute('PRAGMA table_info(learning_events)')}; a={r[1] for r in c.execute('PRAGMA table_info(adventure_sessions)')}; e=c.execute('SELECT sql FROM sqlite_master WHERE type=? AND name=?', ('table','learning_events')).fetchone()[0]; tables={r[0] for r in c.execute('SELECT name FROM sqlite_master WHERE type=?', ('table',))}; settings={r[1] for r in c.execute('PRAGMA table_info(learning_profile_settings)')}; timeline={r[1] for r in c.execute('PRAGMA table_info(emulator_timeline_events)')}; study={r[1] for r in c.execute('PRAGMA table_info(study_cards)')}; ke={r[1] for r in c.execute('PRAGMA table_info(knowledge_entities)')}; ka={r[1] for r in c.execute('PRAGMA table_info(knowledge_assertions)')}; print('user_version='+str(v)+'; session_id='+str('session_id' in d)+'; frame_sequence='+str('frame_sequence' in d)+'; translation_context='+str('context' in t)+'; reading_captures='+str('reading_captures' in tables)+'; reading_positions='+str('reading_positions' in tables)+'; assertion_revisions='+str('knowledge_assertion_revisions' in tables)+'; assertion_conflicts='+str('knowledge_assertion_conflicts' in tables)+'; speaker_profiles='+str('speaker_profiles' in tables)+'; dialog_speaker_assignments='+str('dialog_speaker_assignments' in tables)+'; speaker_history='+str('dialog_speaker_assignment_history' in tables)+'; knowledge_profile_branch='+str('profile_id' in ke and {'profile_id','branch_id'} <= ka)+'; adventure_sessions='+str('session_id' in a)+'; emulator_timeline_events='+str({'event_id','event_type','session_id'} <= timeline)+'; profile_timezone='+str('timezone' in settings)+'; evidence_exclusion='+str('excluded_at' in l)+'; study_card_recovery='+str({'suspended_at','archived_at'} <= study)+'; writing_dimension='+str('writing' in e)); assert v == 31 and {'session_id','frame_sequence'} <= d and 'context' in t and 'reading_captures' in tables and 'reading_positions' in tables and 'knowledge_assertion_revisions' in tables and 'knowledge_assertion_conflicts' in tables and 'speaker_profiles' in tables and 'dialog_speaker_assignments' in tables and 'dialog_speaker_assignment_history' in tables and 'profile_id' in ke and {'profile_id','branch_id'} <= ka and 'session_id' in a and {'event_id','event_type','session_id'} <= timeline and {'timezone','policy_version','minimum_evidence','recognized_threshold_milli','consolidated_threshold_milli'} <= settings and 'excluded_at' in l and {'suspended_at','archived_at'} <= study and 'writing' in e"
    & python -c $verifyDatabase
    if ($LASTEXITCODE -ne 0) { throw 'Installed database schema smoke failed.' }
    Write-Host 'NSIS installation, x64 app startup, legal resources, and schema v31 smoke passed.'
}
finally {
    Remove-Item Env:\KOTOBA_SMOKE_DATABASE -ErrorAction SilentlyContinue
    if ($appProcess) {
        $appProcess.Refresh()
        if (-not $appProcess.HasExited) {
            Stop-Process -Id $appProcess.Id -Force -ErrorAction SilentlyContinue
            Wait-Process -Id $appProcess.Id -Timeout 10 -ErrorAction SilentlyContinue
        }
    }
}
