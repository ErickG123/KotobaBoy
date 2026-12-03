use sha2::{Digest, Sha256};
use std::{fs, path::Path};
use tauri::{Manager, State};

pub(crate) fn remove_local_capture(app: &tauri::AppHandle, hash: &str) -> Result<(), String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("captures");
    remove_local_capture_from(&directory, hash)
}

pub(crate) fn remove_local_capture_from(directory: &Path, hash: &str) -> Result<(), String> {
    if hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("Hash do recorte local invalido.".into());
    }
    let path = directory.join(format!("{hash}.png"));
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

pub(crate) fn prune_unreferenced_captures(
    app: &tauri::AppHandle,
    storage: &kotobaboy_storage::AppStorage,
) -> std::io::Result<()> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(std::io::Error::other)?
        .join("captures");
    let referenced = storage.capture_hashes().map_err(std::io::Error::other)?;
    prune_capture_directory(
        &directory,
        &referenced,
        std::time::Duration::from_secs(24 * 60 * 60),
    )
}

pub(crate) fn prune_capture_directory(
    directory: &Path,
    referenced: &std::collections::HashSet<String>,
    stale_after: std::time::Duration,
) -> std::io::Result<()> {
    if !directory.is_dir() {
        return Ok(());
    }
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };
        let modified = entry
            .metadata()?
            .modified()
            .unwrap_or(std::time::UNIX_EPOCH);
        if modified.elapsed().unwrap_or_default() < stale_after {
            continue;
        }
        let valid_hash_prefix = name
            .as_bytes()
            .get(..64)
            .is_some_and(|prefix| prefix.iter().all(u8::is_ascii_hexdigit));
        let is_temp = name.len() == 68 && name.ends_with(".tmp") && valid_hash_prefix;
        let is_png = name.len() == 68 && name.ends_with(".png") && valid_hash_prefix;
        let hash = if is_png { &name[..64] } else { "" };
        if is_temp || (is_png && !referenced.contains(hash)) {
            fs::remove_file(path)?;
        }
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn store_capture_png(
    request: tauri::ipc::Request<'_>,
    app: tauri::AppHandle,
) -> Result<String, String> {
    let bytes = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => bytes,
        tauri::ipc::InvokeBody::Json(_) => {
            return Err("A imagem da captura deve ser enviada como PNG binario.".into());
        }
    };
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("captures");
    persist_capture_png(&directory, bytes)
}

pub(crate) fn persist_capture_png(directory: &Path, bytes: &[u8]) -> Result<String, String> {
    if bytes.len() < 24 || bytes.len() > 8 * 1024 * 1024 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n")
    {
        return Err("PNG da captura vazio, invalido ou acima de 8 MiB.".into());
    }
    let width_bytes: [u8; 4] = bytes
        .get(16..20)
        .and_then(|value| value.try_into().ok())
        .ok_or_else(|| "Cabecalho PNG sem largura valida.".to_owned())?;
    let height_bytes: [u8; 4] = bytes
        .get(20..24)
        .and_then(|value| value.try_into().ok())
        .ok_or_else(|| "Cabecalho PNG sem altura valida.".to_owned())?;
    let width = u32::from_be_bytes(width_bytes);
    let height = u32::from_be_bytes(height_bytes);
    if width == 0 || height == 0 || width > 240 || height > 160 {
        return Err("Dimensoes do recorte excedem a resolucao nativa maxima.".into());
    }
    let crop_sha256 = format!("{:x}", Sha256::digest(bytes));
    fs::create_dir_all(directory).map_err(|error| error.to_string())?;
    let target = directory.join(format!("{crop_sha256}.png"));
    if target.exists() {
        let existing = fs::read(&target).map_err(|error| error.to_string())?;
        if format!("{:x}", Sha256::digest(existing)) == crop_sha256 {
            return Ok(crop_sha256);
        }
        return Err("Hash de captura existente nao corresponde ao conteudo.".into());
    }
    let temporary = directory.join(format!("{crop_sha256}.tmp"));
    fs::write(&temporary, bytes).map_err(|error| error.to_string())?;
    if let Err(error) = fs::rename(&temporary, &target) {
        if target.exists() {
            let _ = fs::remove_file(&temporary);
            let existing = fs::read(&target).map_err(|read_error| read_error.to_string())?;
            if format!("{:x}", Sha256::digest(existing)) == crop_sha256 {
                return Ok(crop_sha256);
            }
        }
        let _ = fs::remove_file(&temporary);
        return Err(error.to_string());
    }
    Ok(crop_sha256)
}

#[tauri::command]
pub(crate) fn ocr_status(runtime: State<'_, kotobaboy_ocr_runtime::OcrRuntime>) -> bool {
    runtime.is_configured()
}

#[tauri::command]
pub(crate) fn cancel_ocr(runtime: State<'_, kotobaboy_ocr_runtime::OcrRuntime>) {
    runtime.cancel();
}

#[tauri::command]
pub(crate) async fn recognize_crop(
    request: tauri::ipc::Request<'_>,
    runtime: State<'_, kotobaboy_ocr_runtime::OcrRuntime>,
) -> Result<kotobaboy_ocr_runtime::OcrResult, String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => {
            let runtime = runtime.inner().clone();
            let permit = runtime.reserve().map_err(|error| error.to_string())?;
            let png = bytes.to_vec();
            tauri::async_runtime::spawn_blocking(move || {
                runtime.recognize_png_reserved(&png, permit)
            })
            .await
            .map_err(|error| format!("Tarefa OCR encerrou inesperadamente: {error}"))?
            .map_err(|error| error.to_string())
        }
        tauri::ipc::InvokeBody::Json(_) => {
            Err("A captura OCR deve ser enviada como PNG binário.".into())
        }
    }
}
