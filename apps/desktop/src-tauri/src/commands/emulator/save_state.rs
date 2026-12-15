use super::*;
use emulator_contracts::SaveSlot;

const SAVE_STATE_CORE_TAG: &[u8] = b"mgba-0.10.5";
const SAVE_STATE_V2_HEADER_LEN: usize = 5 + 64 + SAVE_STATE_CORE_TAG.len();
const MAX_SAVE_STATE_BYTES: u64 = 64 * 1024 * 1024 + SAVE_STATE_V2_HEADER_LEN as u64;
const MAX_SLOT_SNAPSHOTS: usize = 10;

#[tauri::command]
pub(crate) fn save_state(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    let hash = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?
        .sha256;
    let bytes = runtime.save_state().map_err(|error| format!("{error:?}"))?;
    let payload = encode_save_state(&hash, &bytes);
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states");
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let target = directory.join(format!("{hash}.state"));
    write_with_rotating_backups(&directory, &target, &payload, 2)
}

#[tauri::command]
pub(crate) fn load_state(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
    session: State<'_, crate::commands::study::AppSession>,
) -> Result<(), String> {
    let hash = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?
        .sha256;
    let path = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states")
        .join(format!("{hash}.state"));
    let payload = fs::read(path).map_err(|error| format!("Save state não encontrado: {error}"))?;
    let state = decode_save_state(&payload, &hash, true)?;
    runtime
        .load_state(state.to_vec())
        .map_err(|error| format!("{error:?}"))?;
    let _ = session.advance_branch();
    Ok(())
}

#[tauri::command]
pub(crate) fn quick_resume_available(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<bool, String> {
    let Some(identity) = runtime.status().rom else {
        return Ok(false);
    };
    let path = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states")
        .join(format!("{}.state", identity.sha256));
    let payload = match fs::read(path) {
        Ok(payload) => payload,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(error) => return Err(error.to_string()),
    };
    Ok(decode_save_state(&payload, &identity.sha256, false).is_ok())
}

#[tauri::command]
pub(crate) fn export_save_state(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<bool, String> {
    let identity = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?;
    let path = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states")
        .join(format!("{}.state", identity.sha256));
    let payload = fs::read(path).map_err(|error| error.to_string())?;
    decode_save_state(&payload, &identity.sha256, true)?;
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Estado KotobaBoy", &["kbst"])
        .set_file_name("kotobaboy-state.kbst")
        .blocking_save_file()
    else {
        return Ok(false);
    };
    let target = file
        .into_path()
        .map_err(|error| format!("Destino de exportação inválido: {error}"))?;
    if !is_kbst_path(&target) {
        return Err("O estado exportado precisa usar a extensão .kbst.".into());
    }
    export_atomically(&target, &payload)?;
    Ok(true)
}

#[tauri::command]
pub(crate) fn import_save_state(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<bool, String> {
    let identity = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?;
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Estado KotobaBoy", &["kbst"])
        .blocking_pick_file()
    else {
        return Ok(false);
    };
    let source = file
        .into_path()
        .map_err(|error| format!("Arquivo de importação inválido: {error}"))?;
    if !is_kbst_path(&source) {
        return Err("Selecione um arquivo .kbst do KotobaBoy.".into());
    }
    let metadata = fs::metadata(&source).map_err(|error| error.to_string())?;
    if !metadata.is_file() || metadata.len() > 64 * 1024 * 1024 + SAVE_STATE_V2_HEADER_LEN as u64 {
        return Err("O arquivo de estado excede o limite permitido.".into());
    }
    let payload = fs::read(source).map_err(|error| error.to_string())?;
    let state = decode_save_state(&payload, &identity.sha256, false)?;
    runtime
        .load_state(state.to_vec())
        .map_err(|error| format!("{error:?}"))?;
    Ok(true)
}

pub(super) fn export_atomically(target: &std::path::Path, payload: &[u8]) -> Result<(), String> {
    let directory = target
        .parent()
        .ok_or_else(|| "Destino de exportação inválido.".to_owned())?;
    fs::create_dir_all(directory).map_err(|error| error.to_string())?;
    let file_name = target
        .file_name()
        .ok_or_else(|| "Nome do arquivo de exportação inválido.".to_owned())?;
    let temporary = directory.join(format!("{}.tmp", file_name.to_string_lossy()));
    let backup = directory.join(format!("{}.bak", file_name.to_string_lossy()));
    fs::write(&temporary, payload).map_err(|error| error.to_string())?;
    let mut moved_original = false;
    let result = (|| {
        if target.exists() {
            if backup.exists() {
                fs::remove_file(&backup).map_err(|error| error.to_string())?;
            }
            fs::rename(target, &backup).map_err(|error| error.to_string())?;
            moved_original = true;
        }
        fs::rename(&temporary, target).map_err(|error| error.to_string())
    })();
    if result.is_err() && moved_original && !target.exists() {
        let _ = fs::rename(&backup, target);
    }
    if result.is_ok() && backup.exists() {
        let _ = fs::remove_file(&backup);
    }
    if temporary.exists() {
        let _ = fs::remove_file(temporary);
    }
    result
}

pub(super) fn is_kbst_path(path: &std::path::Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("kbst"))
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct SaveSlotFile {
    pub(super) schema_version: u8,
    pub(super) slot: SaveSlot,
    pub(super) state_file: String,
}

#[tauri::command]
pub(crate) fn list_state_slots(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<Vec<SaveSlot>, String> {
    let Some(identity) = runtime.status().rom else {
        return Ok(Vec::new());
    };
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states")
        .join(&identity.sha256);
    let mut slots = Vec::new();
    for index in 1..=5 {
        let id = format!("slot-{index}");
        if let Some(metadata) = read_slot_metadata(&directory, &id, &identity.sha256)? {
            slots.push(metadata.slot);
        }
    }
    Ok(slots)
}

#[tauri::command]
pub(crate) fn save_state_slot(
    app: tauri::AppHandle,
    slot_id: String,
    name: String,
    thumbnail_png: Vec<u8>,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<SaveSlot, String> {
    if !valid_slot_id(&slot_id) {
        return Err("Slot inválido.".into());
    }
    let name = validated_slot_name(&name)?;
    if thumbnail_png.len() > 1_000_000 || !thumbnail_png.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("Thumbnail PNG inválida ou maior que 1 MiB.".into());
    }
    let identity = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?;
    let state = runtime.save_state().map_err(|error| format!("{error:?}"))?;
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states")
        .join(&identity.sha256);
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let saved_at = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    let timestamp = saved_at.as_nanos();
    let state_file = format!("{slot_id}-{timestamp}.state");
    let state_path = directory.join(&state_file);
    let payload = encode_save_state(&identity.sha256, &state);
    write_with_rotating_backups(&directory, &state_path, &payload, 0)?;

    let (width, height) = identity.platform.framebuffer_size();
    let slot = SaveSlot {
        id: slot_id.clone(),
        name: name.to_owned(),
        rom_sha256: identity.sha256.clone(),
        saved_at: timestamp.to_string(),
        width,
        height,
        thumbnail_png,
    };
    let metadata = SaveSlotFile {
        schema_version: 1,
        slot: slot.clone(),
        state_file,
    };
    let metadata_path = directory.join(format!("{slot_id}.json"));
    let metadata_payload = match serde_json::to_vec(&metadata) {
        Ok(payload) => payload,
        Err(error) => {
            let _ = fs::remove_file(&state_path);
            return Err(error.to_string());
        }
    };
    if let Err(error) =
        write_with_rotating_backups(&directory, &metadata_path, &metadata_payload, 1)
    {
        let _ = fs::remove_file(state_path);
        return Err(error);
    }
    let metadata_backup = directory.join(format!("{slot_id}.json.bak1"));
    let _ = fs::remove_file(metadata_backup);
    let _ = prune_slot_state_history(&directory, &slot_id, MAX_SLOT_SNAPSHOTS);
    Ok(slot)
}

#[tauri::command]
pub(crate) fn rename_state_slot(
    app: tauri::AppHandle,
    slot_id: String,
    name: String,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<SaveSlot, String> {
    if !valid_slot_id(&slot_id) {
        return Err("Slot inválido.".into());
    }
    let name = validated_slot_name(&name)?;
    let identity = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?;
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states")
        .join(&identity.sha256);
    let slot = rename_slot_metadata(&directory, &slot_id, &identity.sha256, &name)?;
    Ok(slot)
}

pub(super) fn validated_slot_name(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > 40 || name.chars().any(char::is_control) {
        return Err("O nome do slot deve ter de 1 a 40 caracteres.".into());
    }
    Ok(name.to_owned())
}

pub(super) fn rename_slot_metadata(
    directory: &std::path::Path,
    slot_id: &str,
    rom_sha256: &str,
    name: &str,
) -> Result<SaveSlot, String> {
    let name = validated_slot_name(name)?;
    let mut metadata = read_slot_metadata(directory, slot_id, rom_sha256)?
        .ok_or_else(|| "Slot incompatível ou ainda não salvo para a ROM atual.".to_owned())?;

    let metadata_path = directory.join(format!("{slot_id}.json"));
    let metadata_backup = directory.join(format!("{slot_id}.json.bak1"));
    let current_is_valid = fs::read(&metadata_path)
        .ok()
        .and_then(|bytes| serde_json::from_slice::<SaveSlotFile>(&bytes).ok())
        .is_some_and(|file| valid_slot_metadata(&file, directory, slot_id, rom_sha256));
    if !current_is_valid {
        if metadata_path.exists() {
            fs::remove_file(&metadata_path).map_err(|error| error.to_string())?;
        }
        if metadata_backup.exists() {
            fs::rename(&metadata_backup, &metadata_path).map_err(|error| error.to_string())?;
        }
    }

    metadata.slot.name = name;
    let payload = serde_json::to_vec(&metadata).map_err(|error| error.to_string())?;
    write_with_rotating_backups(directory, &metadata_path, &payload, 1)?;
    Ok(metadata.slot)
}

#[tauri::command]
pub(crate) fn load_state_slot(
    app: tauri::AppHandle,
    slot_id: String,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
    session: State<'_, crate::commands::study::AppSession>,
) -> Result<(), String> {
    if !valid_slot_id(&slot_id) {
        return Err("Slot inválido.".into());
    }
    let identity = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?;
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states")
        .join(&identity.sha256);
    let metadata = read_slot_metadata(&directory, &slot_id, &identity.sha256)?
        .ok_or_else(|| "Slot incompatível ou ainda não salvo para a ROM atual.".to_owned())?;
    let slot_path = directory.join(metadata.state_file);
    let slot_file = fs::metadata(&slot_path).map_err(|error| error.to_string())?;
    if !slot_file.is_file() || slot_file.len() > MAX_SAVE_STATE_BYTES {
        return Err("O arquivo do slot excede o limite permitido.".into());
    }
    let payload = fs::read(slot_path).map_err(|error| error.to_string())?;
    let state = decode_save_state(&payload, &identity.sha256, false)?;
    let current_state = runtime
        .save_state()
        .map_err(|error| format!("Não foi possível proteger o estado atual: {error:?}"))?;
    let recovery_directory = directory.join("recovery");
    let recovery_target = recovery_directory.join("before-slot-restore.state");
    let recovery_payload = encode_save_state(&identity.sha256, &current_state);
    write_with_rotating_backups(&recovery_directory, &recovery_target, &recovery_payload, 3)
        .map_err(|error| format!("Não foi possível criar backup antes da restauração: {error}"))?;
    runtime
        .load_state(state.to_vec())
        .map_err(|error| format!("{error:?}"))?;
    let _ = session.advance_branch();
    Ok(())
}

#[tauri::command]
pub(crate) fn load_adventure_snapshot(
    app: tauri::AppHandle,
    game_sha256: String,
    slot_id: String,
    saved_at: String,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
    session: State<'_, crate::commands::study::AppSession>,
) -> Result<(), String> {
    if !valid_slot_id(&slot_id)
        || saved_at.is_empty()
        || saved_at.len() > 39
        || !saved_at.bytes().all(|byte| byte.is_ascii_digit())
    {
        return Err("Referência de snapshot inválida.".into());
    }
    let identity = runtime
        .status()
        .rom
        .ok_or_else(|| "Carregue a mesma ROM para restaurar este snapshot.".to_owned())?;
    if identity.sha256 != game_sha256 {
        return Err("O snapshot pertence a outra ROM.".into());
    }
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states")
        .join(&identity.sha256);
    let state_file = format!("{slot_id}-{saved_at}.state");
    if !valid_slot_state_file(&slot_id, &state_file) {
        return Err("Referência de snapshot inválida.".into());
    }
    let snapshot_path = directory.join(state_file);
    let metadata = fs::symlink_metadata(&snapshot_path)
        .map_err(|_| "Este snapshot não está mais disponível.".to_owned())?;
    if !metadata.file_type().is_file() || metadata.len() > MAX_SAVE_STATE_BYTES {
        return Err("O arquivo do snapshot excede o limite permitido.".into());
    }
    let payload = fs::read(snapshot_path).map_err(|error| error.to_string())?;
    let state = decode_save_state(&payload, &identity.sha256, false)?;
    let current_state = runtime
        .save_state()
        .map_err(|error| format!("Não foi possível proteger o estado atual: {error:?}"))?;
    let recovery_directory = directory.join("recovery");
    let recovery_target = recovery_directory.join("before-timeline-restore.state");
    let recovery_payload = encode_save_state(&identity.sha256, &current_state);
    write_with_rotating_backups(&recovery_directory, &recovery_target, &recovery_payload, 3)
        .map_err(|error| format!("Não foi possível criar backup antes da restauração: {error}"))?;
    runtime
        .load_state(state.to_vec())
        .map_err(|error| format!("{error:?}"))?;
    let _ = session.advance_branch();
    Ok(())
}

pub(super) fn prune_slot_state_history(
    directory: &std::path::Path,
    slot_id: &str,
    retain: usize,
) -> Result<(), String> {
    let prefix = format!("{slot_id}-");
    let mut snapshots = fs::read_dir(directory)
        .map_err(|error| error.to_string())?
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let file_type = entry.file_type().ok()?;
            if !file_type.is_file() {
                return None;
            }
            let name = entry.file_name();
            let name = name.to_str()?;
            let timestamp = name
                .strip_prefix(&prefix)?
                .strip_suffix(".state")?
                .parse::<u128>()
                .ok()?;
            Some((timestamp, entry.path()))
        })
        .collect::<Vec<_>>();
    snapshots.sort_by_key(|snapshot| std::cmp::Reverse(snapshot.0));
    for (_, path) in snapshots.into_iter().skip(retain) {
        fs::remove_file(path).map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub(super) fn encode_save_state(rom_sha256: &str, state: &[u8]) -> Vec<u8> {
    let mut payload = Vec::with_capacity(SAVE_STATE_V2_HEADER_LEN + state.len());
    payload.extend_from_slice(b"KBST2");
    payload.extend_from_slice(rom_sha256.as_bytes());
    payload.extend_from_slice(SAVE_STATE_CORE_TAG);
    payload.extend_from_slice(state);
    payload
}

pub(super) fn read_slot_metadata(
    directory: &std::path::Path,
    slot_id: &str,
    rom_sha256: &str,
) -> Result<Option<SaveSlotFile>, String> {
    for file_name in [format!("{slot_id}.json"), format!("{slot_id}.json.bak1")] {
        let path = directory.join(file_name);
        let bytes = match fs::read(path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
            Err(error) => return Err(error.to_string()),
        };
        let Ok(metadata) = serde_json::from_slice::<SaveSlotFile>(&bytes) else {
            continue;
        };
        if valid_slot_metadata(&metadata, directory, slot_id, rom_sha256) {
            return Ok(Some(metadata));
        }
    }
    Ok(None)
}

fn valid_slot_metadata(
    metadata: &SaveSlotFile,
    directory: &std::path::Path,
    slot_id: &str,
    rom_sha256: &str,
) -> bool {
    let thumbnail_valid = metadata.slot.thumbnail_png.len() <= 1_000_000
        && metadata
            .slot
            .thumbnail_png
            .starts_with(b"\x89PNG\r\n\x1a\n");
    metadata.schema_version == 1
        && metadata.slot.id == slot_id
        && metadata.slot.rom_sha256 == rom_sha256
        && !metadata.slot.name.trim().is_empty()
        && metadata.slot.name.chars().count() <= 40
        && !metadata.slot.name.chars().any(char::is_control)
        && thumbnail_valid
        && valid_slot_state_file(slot_id, &metadata.state_file)
        && directory.join(&metadata.state_file).is_file()
}

pub(super) fn decode_save_state<'a>(
    payload: &'a [u8],
    expected_rom_sha256: &str,
    allow_legacy_v1: bool,
) -> Result<&'a [u8], String> {
    if payload.len() >= SAVE_STATE_V2_HEADER_LEN
        && &payload[..5] == b"KBST2"
        && &payload[5..69] == expected_rom_sha256.as_bytes()
        && &payload[69..SAVE_STATE_V2_HEADER_LEN] == SAVE_STATE_CORE_TAG
    {
        return Ok(&payload[SAVE_STATE_V2_HEADER_LEN..]);
    }
    if allow_legacy_v1
        && payload.len() >= 69
        && &payload[..5] == b"KBST1"
        && &payload[5..69] == expected_rom_sha256.as_bytes()
    {
        return Ok(&payload[69..]);
    }
    Err("Save state incompatível com a ROM, o schema ou a versão mGBA atual.".into())
}

pub(super) fn valid_slot_id(slot_id: &str) -> bool {
    matches!(
        slot_id,
        "slot-1" | "slot-2" | "slot-3" | "slot-4" | "slot-5"
    )
}

pub(super) fn valid_slot_state_file(slot_id: &str, file_name: &str) -> bool {
    file_name.starts_with(&format!("{slot_id}-"))
        && file_name.ends_with(".state")
        && std::path::Path::new(file_name)
            .file_name()
            .is_some_and(|name| name == file_name)
}

#[tauri::command]
pub(crate) fn flush_sram(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    flush_sram_to_disk(&app, &runtime)
}

pub(crate) fn flush_sram_to_disk(
    app: &tauri::AppHandle,
    runtime: &emulator_runtime::EmulatorRuntime,
) -> Result<(), String> {
    let Some(identity) = runtime.status().rom else {
        return Ok(());
    };
    let sram = runtime
        .save_sram()
        .map_err(|error| format!("Falha ao copiar SRAM: {error:?}"))?;
    if sram.is_empty() {
        return Ok(());
    }
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("saves");
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let target = directory.join(format!("{}.sram", identity.sha256));
    let mut payload = Vec::with_capacity(69 + sram.len());
    payload.extend_from_slice(b"KBSA1");
    payload.extend_from_slice(identity.sha256.as_bytes());
    payload.extend_from_slice(&sram);
    write_with_rotating_backups(&directory, &target, &payload, 3)
}

pub(super) fn write_with_rotating_backups(
    directory: &std::path::Path,
    target: &std::path::Path,
    payload: &[u8],
    backup_count: usize,
) -> Result<(), String> {
    fs::create_dir_all(directory).map_err(|error| error.to_string())?;
    let file_name = target
        .file_name()
        .ok_or_else(|| "Nome de arquivo de save inválido.".to_owned())?;
    let temporary = directory.join(format!("{}.tmp", file_name.to_string_lossy()));
    fs::write(&temporary, payload).map_err(|error| error.to_string())?;

    let mut moved_original = false;
    let result = (|| {
        if target.exists() {
            for generation in (1..=backup_count).rev() {
                let backup = backup_path(directory, file_name, generation);
                if generation == backup_count {
                    if backup.exists() {
                        fs::remove_file(&backup).map_err(|error| error.to_string())?;
                    }
                } else {
                    let next = backup_path(directory, file_name, generation + 1);
                    if backup.exists() {
                        fs::rename(&backup, &next).map_err(|error| error.to_string())?;
                    }
                }
            }
            fs::rename(target, backup_path(directory, file_name, 1))
                .map_err(|error| error.to_string())?;
            moved_original = true;
        }
        fs::rename(&temporary, target).map_err(|error| error.to_string())
    })();

    if result.is_err() && moved_original {
        let first_backup = backup_path(directory, file_name, 1);
        if !target.exists() {
            let _ = fs::rename(first_backup, target);
        }
    }
    if temporary.exists() {
        let _ = fs::remove_file(temporary);
    }
    result
}

fn backup_path(
    directory: &std::path::Path,
    file_name: &std::ffi::OsStr,
    generation: usize,
) -> std::path::PathBuf {
    directory.join(format!("{}.bak{generation}", file_name.to_string_lossy()))
}
