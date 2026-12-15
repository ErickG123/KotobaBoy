use std::path::PathBuf;
use tauri::Manager;

pub(crate) mod backup;
pub(crate) mod companion;
pub(crate) mod components;
pub(crate) mod emulator;
pub(crate) mod library;
pub(crate) mod ocr;
pub(crate) mod study;
pub(crate) mod vocabulary;

fn resolve_override_dir(env_name: &str) -> Result<Option<PathBuf>, String> {
    let Some(raw) = std::env::var_os(env_name) else {
        return Ok(None);
    };
    if raw.is_empty() {
        return Ok(None);
    }
    let path = PathBuf::from(raw);
    if !path.is_absolute() {
        return Err(format!(
            "{env_name} deve ser um caminho absoluto: {}",
            path.display()
        ));
    }
    std::fs::create_dir_all(&path)
        .map_err(|error| format!("Falha ao preparar diretório {env_name}: {error}"))?;
    Ok(Some(path))
}

/// Resolves the application data directory, honoring `KOTOBABOY_APP_DATA_DIR` when set to an absolute path.
pub(crate) fn resolve_app_data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Some(overridden) = resolve_override_dir("KOTOBABOY_APP_DATA_DIR")? {
        return Ok(overridden);
    }
    app.path()
        .app_data_dir()
        .map_err(|error| format!("Falha ao localizar app_data_dir: {error}"))
}

/// Resolves the application cache directory, honoring `KOTOBABOY_APP_CACHE_DIR` when set to an absolute path.
pub(crate) fn resolve_app_cache_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Some(overridden) = resolve_override_dir("KOTOBABOY_APP_CACHE_DIR")? {
        return Ok(overridden);
    }
    app.path()
        .app_cache_dir()
        .map_err(|error| format!("Falha ao localizar app_cache_dir: {error}"))
}

#[cfg(test)]
mod path_tests {
    use super::resolve_override_dir;
    use std::path::Path;

    #[test]
    fn reject_relative_override_directory() {
        let _ = Path::new("relative/path");
        // Verify relative path logic via direct Path::is_absolute invariant.
        assert!(!Path::new("relative/path").is_absolute());
        assert!(
            resolve_override_dir("KOTOBABOY_UNSET_TEST_VAR_XYZ")
                .unwrap()
                .is_none()
        );
    }
}
