use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Read,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PreRestorePruneReport {
    removed_count: usize,
    remaining_count: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DatabaseBackupReport {
    path: String,
    sha256: String,
    bytes: u64,
    schema_version: u32,
    created_at: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DatabaseBackupPreview {
    path: String,
    sha256: String,
    bytes: u64,
    schema_version: u32,
    supported_schema_version: u32,
    format_version: u32,
    created_at: i64,
    requires_migration: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DatabaseBackupRestoreReport {
    path: String,
    rollback_path: String,
    schema_version: u32,
}

#[tauri::command]
pub(crate) async fn restore_database_backup(
    source_path: String,
    storage: tauri::State<'_, kotobaboy_storage::AppStorage>,
) -> Result<DatabaseBackupRestoreReport, String> {
    let source = std::path::PathBuf::from(source_path);
    if source.extension().and_then(|extension| extension.to_str()) != Some("kbbackup") {
        return Err("Selecione um arquivo com extensão .kbbackup.".into());
    }
    let storage = storage.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let inspection = kotobaboy_storage::AppStorage::inspect_database_backup(
            &source,
            storage
                .schema_version()
                .map_err(|error| error.to_string())?,
        )
        .map_err(|error| error.to_string())?;
        let rollback_path = storage
            .restore_database_backup(&source)
            .map_err(|error| error.to_string())?;
        Ok(DatabaseBackupRestoreReport {
            path: source.to_string_lossy().into_owned(),
            rollback_path: rollback_path.to_string_lossy().into_owned(),
            schema_version: inspection.schema_version,
        })
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub(crate) async fn inspect_database_backup(
    app: tauri::AppHandle,
    storage: tauri::State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Option<DatabaseBackupPreview>, String> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Backup KotobaBoy", &["kbbackup"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let target = file
        .into_path()
        .map_err(|error| format!("Destino de backup inválido: {error}"))?;
    if target.extension().and_then(|extension| extension.to_str()) != Some("kbbackup") {
        return Err("Selecione um arquivo com extensão .kbbackup.".into());
    }
    let supported_schema_version = storage
        .schema_version()
        .map_err(|error| error.to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        let inspection = kotobaboy_storage::AppStorage::inspect_database_backup(
            &target,
            supported_schema_version,
        )
        .map_err(|error| error.to_string())?;
        let mut file = fs::File::open(&target).map_err(|error| error.to_string())?;
        let bytes = file.metadata().map_err(|error| error.to_string())?.len();
        let mut hasher = Sha256::new();
        let mut chunk = [0_u8; 65_536];
        loop {
            let count = file.read(&mut chunk).map_err(|error| error.to_string())?;
            if count == 0 {
                break;
            }
            hasher.update(&chunk[..count]);
        }
        Ok(Some(DatabaseBackupPreview {
            path: target.to_string_lossy().into_owned(),
            sha256: format!("{:x}", hasher.finalize()),
            bytes,
            schema_version: inspection.schema_version,
            supported_schema_version: inspection.supported_schema_version,
            format_version: inspection.format_version,
            created_at: inspection.created_at,
            requires_migration: inspection.requires_migration,
        }))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub(crate) async fn create_database_backup(
    app: tauri::AppHandle,
    storage: tauri::State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Option<DatabaseBackupReport>, String> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Backup KotobaBoy", &["kbbackup"])
        .set_file_name("kotobaboy-backup.kbbackup")
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let target = file
        .into_path()
        .map_err(|error| format!("Destino de backup invÃ¡lido: {error}"))?;
    if target.extension().and_then(|extension| extension.to_str()) != Some("kbbackup") {
        return Err("O backup precisa usar a extensÃ£o .kbbackup.".into());
    }
    if target.exists() {
        return Err(
            "O destino jÃ¡ existe. Escolha um novo nome para evitar sobrescrever um backup.".into(),
        );
    }
    let temporary = target.with_extension("kbbackup.partial");
    let created_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_secs() as i64;
    let storage = storage.inner().clone();
    let report_target = target.clone();
    let report_temporary = temporary.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        let schema_version = storage
            .backup_database(&report_temporary, created_at)
            .map_err(|error| error.to_string())?;
        let mut file = fs::File::open(&report_temporary).map_err(|error| error.to_string())?;
        let bytes = file.metadata().map_err(|error| error.to_string())?.len();
        let mut hasher = Sha256::new();
        let mut chunk = [0_u8; 65_536];
        loop {
            let count = file.read(&mut chunk).map_err(|error| error.to_string())?;
            if count == 0 {
                break;
            }
            hasher.update(&chunk[..count]);
        }
        drop(file);
        fs::rename(&report_temporary, &report_target).map_err(|error| error.to_string())?;
        Ok(DatabaseBackupReport {
            path: report_target.to_string_lossy().into_owned(),
            sha256: format!("{:x}", hasher.finalize()),
            bytes,
            schema_version: u32::try_from(schema_version).map_err(|error| error.to_string())?,
            created_at,
        })
    })
    .await
    .map_err(|error| error.to_string())?;
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result.map(Some)
}

#[tauri::command]
pub(crate) fn prune_pre_restore_backups(
    app: tauri::AppHandle,
    keep_latest: usize,
) -> Result<PreRestorePruneReport, String> {
    let keep = keep_latest.clamp(1, 20);
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    let mut candidates: Vec<(SystemTime, std::path::PathBuf)> = Vec::new();
    let entries = match fs::read_dir(&data_dir) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(PreRestorePruneReport {
                removed_count: 0,
                remaining_count: 0,
            });
        }
        Err(error) => return Err(error.to_string()),
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(meta) = fs::symlink_metadata(&path) else {
            continue;
        };
        if !meta.file_type().is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|value| value.to_str()) else {
            continue;
        };
        if !name.contains("pre-restore") {
            continue;
        }
        let modified = meta.modified().unwrap_or(UNIX_EPOCH);
        candidates.push((modified, path));
    }
    candidates.sort_by_key(|left| std::cmp::Reverse(left.0));
    let mut removed_count = 0usize;
    for (_, path) in candidates.iter().skip(keep) {
        if fs::remove_file(path).is_ok() {
            removed_count += 1;
        }
    }
    let remaining_count = candidates.len().saturating_sub(removed_count);
    Ok(PreRestorePruneReport {
        removed_count,
        remaining_count,
    })
}
