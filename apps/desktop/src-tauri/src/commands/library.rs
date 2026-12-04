use super::{
    emulator::{detect_platform, minimum_header_size},
    ocr::remove_local_capture,
};
use emulator_contracts::{Platform, RomIdentity};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{fs, path::Path};
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub(crate) fn select_and_load_rom(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Option<RomIdentity>, String> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("ROM de jogo", &["gb", "gbc", "gba"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let selected = file
        .into_path()
        .map_err(|error| format!("Caminho selecionado inválido: {error}"))?;
    load_rom_path(&app, &selected, &runtime, &storage).map(Some)
}

fn load_rom_path(
    app: &tauri::AppHandle,
    selected: &Path,
    runtime: &emulator_runtime::EmulatorRuntime,
    storage: &kotobaboy_storage::AppStorage,
) -> Result<RomIdentity, String> {
    if !selected.is_absolute() {
        return Err("O caminho da ROM precisa ser absoluto.".into());
    }
    let canonical = fs::canonicalize(selected)
        .map_err(|error| format!("Não foi possível acessar a ROM: {error}"))?;
    let extension = canonical
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    let platform = match extension.as_str() {
        "gb" => Platform::Gb,
        "gbc" => Platform::Gbc,
        "gba" => Platform::Gba,
        _ => return Err("Formato não suportado. Selecione um arquivo .gb, .gbc ou .gba.".into()),
    };
    let metadata = fs::metadata(&canonical)
        .map_err(|error| format!("Não foi possível ler os metadados: {error}"))?;
    if !metadata.is_file()
        || metadata.len() > 64 * 1024 * 1024
        || metadata.len() < minimum_header_size(platform)
    {
        return Err("Tamanho de arquivo inválido para uma ROM suportada.".into());
    }
    let bytes =
        fs::read(&canonical).map_err(|error| format!("Falha ao ler ROM selecionada: {error}"))?;
    let detected = detect_platform(&bytes, platform)?;
    let hash = Sha256::digest(&bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    let identity = RomIdentity {
        sha256: hash,
        platform: detected,
        size_bytes: bytes.len() as u64,
    };
    runtime
        .load_rom(detected, bytes, identity.clone())
        .map_err(|error| format!("Falha ao iniciar a ROM: {error:?}"))?;
    let sram_path = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("saves")
        .join(format!("{}.sram", identity.sha256));
    if sram_path.is_file() {
        let save =
            fs::read(&sram_path).map_err(|error| format!("Falha ao ler SRAM local: {error}"))?;
        if save.len() < 69 || &save[..5] != b"KBSA1" || &save[5..69] != identity.sha256.as_bytes() {
            let _ = runtime.pause();
            return Err("SRAM local invalida ou vinculada a outra ROM.".into());
        }
        if let Err(error) = runtime.load_sram(save[69..].to_vec()) {
            let _ = runtime.pause();
            return Err(format!("Falha ao restaurar SRAM: {error:?}"));
        }
    }
    if let Err(error) = storage.register_game(&identity, &canonical) {
        let _ = runtime.pause();
        return Err(format!(
            "ROM carregou e foi pausada, mas não foi possível registrar na biblioteca local: {error}"
        ));
    }
    let session = app.state::<super::study::AppSession>();
    if let Err(error) = session.start_game_session(storage, &identity.sha256) {
        let _ = runtime.pause();
        return Err(format!(
            "ROM carregou e foi pausada, mas não foi possível registrar a sessão local: {error}"
        ));
    }
    Ok(identity)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct GameSummary {
    sha256: String,
    platform: String,
    file_name: String,
    size_bytes: u64,
    available: bool,
}

#[tauri::command]
pub(crate) fn library_games(
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<GameSummary>, String> {
    storage
        .list_games()
        .map(|games| {
            games
                .into_iter()
                .map(|game| GameSummary {
                    sha256: game.sha256,
                    platform: format!("{:?}", game.platform).to_lowercase(),
                    file_name: game
                        .path
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .into_owned(),
                    size_bytes: game.size_bytes,
                    available: game.path.is_file(),
                })
                .collect()
        })
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn remove_library_game(
    sha256: String,
    app: tauri::AppHandle,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    let (removed, orphaned_captures) = storage
        .remove_game_with_captures(&sha256)
        .map_err(|error| error.to_string())?;
    for hash in orphaned_captures {
        remove_local_capture(&app, &hash)?;
    }
    Ok(removed)
}

#[tauri::command]
pub(crate) fn launch_catalog_game(
    app: tauri::AppHandle,
    sha256: String,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<RomIdentity, String> {
    let path = storage
        .game_path(&sha256)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "Jogo não encontrado na biblioteca local.".to_owned())?;
    if !path.is_file() {
        return Err("O arquivo foi movido ou removido. Selecione a ROM novamente para atualizar a biblioteca.".into());
    }
    load_rom_path(&app, &path, &runtime, &storage)
}
