use serde::Serialize;
use std::{fs, io, path::Path};
use tauri::Manager;

const MAX_SCANNED_ENTRIES: usize = 5_000;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct FolderUsage {
    bytes: u64,
    files: usize,
    entries_scanned: usize,
    scan_limited: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ResourceUsage {
    app_database_bytes: u64,
    language_database_bytes: u64,
    captures: FolderUsage,
    ocr_cache: FolderUsage,
}

fn scan_folder(root: &Path) -> io::Result<FolderUsage> {
    let mut usage = FolderUsage::default();
    if fs::symlink_metadata(root).is_ok_and(|metadata| metadata.file_type().is_dir()) {
        for entry in fs::read_dir(root)? {
            if usage.entries_scanned >= MAX_SCANNED_ENTRIES {
                usage.scan_limited = true;
                break;
            }
            let entry = entry?;
            usage.entries_scanned += 1;
            let metadata = fs::symlink_metadata(entry.path())?;
            let file_type = metadata.file_type();
            if file_type.is_symlink() {
                continue;
            }
            if file_type.is_file() {
                usage.files += 1;
                usage.bytes = usage.bytes.saturating_add(metadata.len());
            } else if file_type.is_dir() {
                usage.scan_limited = true;
            }
        }
    }
    Ok(usage)
}

fn file_size(path: &Path) -> io::Result<u64> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.file_type().is_file() => Ok(metadata.len()),
        Ok(_) => Ok(0),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(0),
        Err(error) => Err(error),
    }
}

#[tauri::command]
pub(crate) fn resource_usage(app: tauri::AppHandle) -> Result<ResourceUsage, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    let cache_dir = app
        .path()
        .app_cache_dir()
        .map_err(|error| error.to_string())?;
    Ok(ResourceUsage {
        app_database_bytes: file_size(&data_dir.join("kotobaboy.sqlite3"))
            .map_err(|error| error.to_string())?,
        language_database_bytes: file_size(&data_dir.join("language-data.sqlite3"))
            .map_err(|error| error.to_string())?,
        captures: scan_folder(&data_dir.join("captures")).map_err(|error| error.to_string())?,
        ocr_cache: scan_folder(&cache_dir.join("ocr-crops")).map_err(|error| error.to_string())?,
    })
}

#[cfg(test)]
mod tests {
    use super::scan_folder;
    use std::fs;
    use std::sync::atomic::{AtomicU64, Ordering};

    static TEST_DIRECTORY_ID: AtomicU64 = AtomicU64::new(0);

    #[test]
    fn resource_scan_counts_only_files_under_the_given_directory() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "kotobaboy-resource-{}-{unique}-{}",
            std::process::id(),
            TEST_DIRECTORY_ID.fetch_add(1, Ordering::Relaxed),
        ));
        fs::create_dir(&directory).unwrap();
        fs::write(directory.join("one.png"), [1_u8; 7]).unwrap();
        fs::create_dir(directory.join("nested")).unwrap();
        fs::write(directory.join("nested").join("two.bin"), [2_u8; 11]).unwrap();
        let usage = scan_folder(&directory).unwrap();
        assert_eq!(usage.files, 1);
        assert_eq!(usage.bytes, 7);
        assert!(usage.scan_limited);
        fs::remove_dir_all(directory).unwrap();
    }
}
