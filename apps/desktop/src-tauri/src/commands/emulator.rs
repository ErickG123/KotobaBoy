use emulator_contracts::Platform;
use emulator_contracts::SaveSlot;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

const SAVE_STATE_CORE_TAG: &[u8] = b"mgba-0.10.5";
const SAVE_STATE_V2_HEADER_LEN: usize = 5 + 64 + SAVE_STATE_CORE_TAG.len();
const MAX_SAVE_STATE_BYTES: u64 = 64 * 1024 * 1024 + SAVE_STATE_V2_HEADER_LEN as u64;
const MAX_SLOT_SNAPSHOTS: usize = 10;
const MAX_RECORDING_BYTES: u64 = 64 * 1024 * 1024;
const MAX_RECORDING_CHUNK_BYTES: usize = 1024 * 1024;

#[derive(Default)]
pub(crate) struct RecordingStorage {
    next_id: AtomicU64,
    active: Mutex<HashMap<String, RecordingWriter>>,
}

struct RecordingWriter {
    target: PathBuf,
    temporary: PathBuf,
    file: File,
    bytes_written: u64,
    header: [u8; 4],
    header_bytes: usize,
}

impl RecordingStorage {
    fn start_target(&self, target: PathBuf) -> Result<String, String> {
        if !target
            .extension()
            .and_then(|extension| extension.to_str())
            .is_some_and(|extension| extension.eq_ignore_ascii_case("webm"))
        {
            return Err("A gravacao precisa usar a extensao .webm.".into());
        }
        let mut active = self
            .active
            .lock()
            .map_err(|_| "O controle da gravacao foi perdido.".to_owned())?;
        if !active.is_empty() {
            return Err("Ja existe uma gravacao em andamento.".into());
        }
        let id = format!("recording-{}", self.next_id.fetch_add(1, Ordering::Relaxed));
        let temporary = target.with_file_name(format!(".kotobaboy.{id}.partial"));
        let file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)
            .map_err(|error| format!("Nao foi possivel criar o arquivo temporario: {error}"))?;
        active.insert(
            id.clone(),
            RecordingWriter {
                target,
                temporary,
                file,
                bytes_written: 0,
                header: [0; 4],
                header_bytes: 0,
            },
        );
        Ok(id)
    }

    fn append_chunk(&self, session_id: &str, bytes: &[u8]) -> Result<u64, String> {
        if bytes.is_empty() || bytes.len() > MAX_RECORDING_CHUNK_BYTES {
            return Err("Bloco de video vazio ou acima do limite permitido.".into());
        }
        let mut active = self
            .active
            .lock()
            .map_err(|_| "O controle da gravacao foi perdido.".to_owned())?;
        let writer = active
            .get_mut(session_id)
            .ok_or_else(|| "A gravacao nao esta mais ativa.".to_owned())?;
        let next_total = writer
            .bytes_written
            .checked_add(bytes.len() as u64)
            .filter(|total| *total <= MAX_RECORDING_BYTES)
            .ok_or_else(|| "A gravacao atingiu o limite de 64 MiB.".to_owned())?;
        let header_count = (4 - writer.header_bytes).min(bytes.len());
        writer.header[writer.header_bytes..writer.header_bytes + header_count]
            .copy_from_slice(&bytes[..header_count]);
        writer.header_bytes += header_count;
        writer
            .file
            .write_all(bytes)
            .map_err(|error| format!("Falha ao gravar o trecho WebM: {error}"))?;
        writer.bytes_written = next_total;
        Ok(next_total)
    }

    fn finish(&self, session_id: &str) -> Result<Option<String>, String> {
        let Some(mut writer) = self
            .active
            .lock()
            .map_err(|_| "O controle da gravacao foi perdido.".to_owned())?
            .remove(session_id)
        else {
            return Ok(None);
        };
        if let Err(error) = writer.file.flush().and_then(|()| writer.file.sync_all()) {
            drop(writer.file);
            let _ = fs::remove_file(&writer.temporary);
            return Err(format!("Nao foi possivel finalizar a gravacao: {error}"));
        }
        drop(writer.file);
        if writer.header_bytes != 4 || writer.header != [0x1A, 0x45, 0xDF, 0xA3] {
            let _ = fs::remove_file(&writer.temporary);
            return Err("O encoder nao produziu um cabecalho WebM valido.".into());
        }
        let backup = writer.target.with_extension("webm.bak1");
        let had_target = writer.target.exists();
        if had_target {
            if backup.exists()
                && let Err(error) = fs::remove_file(&backup)
            {
                let _ = fs::remove_file(&writer.temporary);
                return Err(format!(
                    "Nao foi possivel liberar o backup anterior: {error}"
                ));
            }
            fs::rename(&writer.target, &backup).map_err(|error| {
                format!("Nao foi possivel proteger o arquivo anterior: {error}")
            })?;
        }
        if let Err(error) = fs::rename(&writer.temporary, &writer.target) {
            if had_target {
                let _ = fs::rename(&backup, &writer.target);
            }
            let _ = fs::remove_file(&writer.temporary);
            return Err(format!(
                "Nao foi possivel finalizar o arquivo WebM: {error}"
            ));
        }
        Ok(Some(writer.target.display().to_string()))
    }

    fn cancel(&self, session_id: &str) -> Result<(), String> {
        if let Some(writer) = self
            .active
            .lock()
            .map_err(|_| "O controle da gravacao foi perdido.".to_owned())?
            .remove(session_id)
        {
            drop(writer.file);
            fs::remove_file(writer.temporary).map_err(|error| error.to_string())?;
        }
        Ok(())
    }
}

impl Drop for RecordingStorage {
    fn drop(&mut self) {
        if let Ok(active) = self.active.get_mut() {
            for (_, writer) in active.drain() {
                drop(writer.file);
                let _ = fs::remove_file(writer.temporary);
            }
        }
    }
}

#[tauri::command]
pub(crate) fn begin_video_recording(
    app: tauri::AppHandle,
    storage: State<'_, RecordingStorage>,
) -> Result<Option<String>, String> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Video WebM (sem audio)", &["webm"])
        .set_file_name("kotobaboy-gravacao.webm")
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let target = file
        .into_path()
        .map_err(|error| format!("Destino da gravacao invalido: {error}"))?;
    storage.start_target(target).map(Some)
}

#[tauri::command]
pub(crate) fn append_video_recording_chunk(
    session_id: String,
    bytes: Vec<u8>,
    storage: State<'_, RecordingStorage>,
) -> Result<u64, String> {
    storage.append_chunk(&session_id, &bytes)
}

#[tauri::command]
pub(crate) fn finish_video_recording(
    session_id: String,
    storage: State<'_, RecordingStorage>,
) -> Result<Option<String>, String> {
    storage.finish(&session_id)
}

#[tauri::command]
pub(crate) fn cancel_video_recording(
    session_id: String,
    storage: State<'_, RecordingStorage>,
) -> Result<(), String> {
    storage.cancel(&session_id)
}

#[tauri::command]
pub(crate) fn pause_emulator(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    runtime.pause().map_err(|error| format!("{error:?}"))
}

#[tauri::command]
pub(crate) fn resume_emulator(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    runtime.resume().map_err(|error| format!("{error:?}"))
}

#[tauri::command]
pub(crate) fn reset_emulator(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    runtime.reset().map_err(|error| format!("{error:?}"))
}

#[tauri::command]
pub(crate) fn advance_emulator_frame(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    runtime
        .frame_advance()
        .map_err(|error| format!("{error:?}"))
}

#[tauri::command]
pub(crate) fn set_emulator_speed(
    speed: emulator_contracts::SpeedMode,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    runtime
        .set_speed(speed)
        .map_err(|error| format!("{error:?}"))
}

#[tauri::command]
pub(crate) fn set_emulator_rewind_policy(
    enabled: bool,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    runtime
        .set_rewind_policy(emulator_contracts::RewindPolicy {
            enabled,
            ..emulator_contracts::RewindPolicy::default()
        })
        .map_err(|error| format!("{error:?}"))
}

#[tauri::command]
pub(crate) fn rewind_emulator(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    runtime.rewind().map_err(|error| format!("{error:?}"))
}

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
        .map_err(|error| format!("{error:?}"))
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

fn export_atomically(target: &std::path::Path, payload: &[u8]) -> Result<(), String> {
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

fn is_kbst_path(path: &std::path::Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("kbst"))
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct SaveSlotFile {
    schema_version: u8,
    slot: SaveSlot,
    state_file: String,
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

fn validated_slot_name(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > 40 || name.chars().any(char::is_control) {
        return Err("O nome do slot deve ter de 1 a 40 caracteres.".into());
    }
    Ok(name.to_owned())
}

fn rename_slot_metadata(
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
        .map_err(|error| format!("{error:?}"))
}

#[tauri::command]
pub(crate) fn load_adventure_snapshot(
    app: tauri::AppHandle,
    game_sha256: String,
    slot_id: String,
    saved_at: String,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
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
        .map_err(|error| format!("{error:?}"))
}

fn prune_slot_state_history(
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

fn encode_save_state(rom_sha256: &str, state: &[u8]) -> Vec<u8> {
    let mut payload = Vec::with_capacity(SAVE_STATE_V2_HEADER_LEN + state.len());
    payload.extend_from_slice(b"KBST2");
    payload.extend_from_slice(rom_sha256.as_bytes());
    payload.extend_from_slice(SAVE_STATE_CORE_TAG);
    payload.extend_from_slice(state);
    payload
}

fn read_slot_metadata(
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

fn decode_save_state<'a>(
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

fn valid_slot_id(slot_id: &str) -> bool {
    matches!(
        slot_id,
        "slot-1" | "slot-2" | "slot-3" | "slot-4" | "slot-5"
    )
}

fn valid_slot_state_file(slot_id: &str, file_name: &str) -> bool {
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

#[tauri::command]
pub(crate) fn set_emulator_cheats(
    app: tauri::AppHandle,
    cheats: Vec<emulator_contracts::EmulatorCheat>,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    let platform = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?
        .platform;
    validate_cheat_package_entries(&cheats, platform)?;
    if cheats.iter().any(|cheat| cheat.enabled) && !runtime.modified_session() {
        flush_sram_to_disk(&app, &runtime)?;
    }
    runtime
        .set_cheats(cheats)
        .map_err(|error| format!("mGBA rejeitou a lista de cheats: {error:?}"))
}

#[tauri::command]
pub(crate) fn export_cheat_package(
    app: tauri::AppHandle,
    cheats: Vec<emulator_contracts::EmulatorCheat>,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<bool, String> {
    let identity = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?;
    validate_cheat_package_entries(&cheats, identity.platform)?;
    let package = emulator_contracts::EmulatorCheatPackage {
        schema_version: 1,
        platform: identity.platform,
        cheats,
    };
    let payload = serde_json::to_vec_pretty(&package).map_err(|error| error.to_string())?;
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Pacote local de códigos KotobaBoy", &["kbc"])
        .set_file_name("kotobaboy-codigos.kbc")
        .blocking_save_file()
    else {
        return Ok(false);
    };
    let target = file
        .into_path()
        .map_err(|error| format!("Destino do pacote inválido: {error}"))?;
    if !is_kbc_path(&target) {
        return Err("O pacote de códigos precisa usar a extensão .kbc.".into());
    }
    export_atomically(&target, &payload)?;
    Ok(true)
}

#[tauri::command]
pub(crate) fn import_cheat_package(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<Option<emulator_contracts::EmulatorCheatPackage>, String> {
    let platform = runtime
        .status()
        .rom
        .ok_or_else(|| "Nenhuma ROM carregada.".to_owned())?
        .platform;
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Pacote local de códigos KotobaBoy", &["kbc"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let source = file
        .into_path()
        .map_err(|error| format!("Arquivo de códigos inválido: {error}"))?;
    if !is_kbc_path(&source) {
        return Err("Selecione um pacote .kbc do KotobaBoy.".into());
    }
    let metadata = fs::metadata(&source).map_err(|error| error.to_string())?;
    if !metadata.is_file() || metadata.len() > 64 * 1024 {
        return Err("O pacote de códigos excede o limite de 64 KiB.".into());
    }
    let payload = fs::read(source).map_err(|error| error.to_string())?;
    let package: emulator_contracts::EmulatorCheatPackage = serde_json::from_slice(&payload)
        .map_err(|error| format!("Pacote .kbc inválido: {error}"))?;
    if package.schema_version != 1 || package.platform != platform {
        return Err("Versão ou plataforma do pacote incompatível com o jogo atual.".into());
    }
    validate_cheat_package_entries(&package.cheats, platform)?;
    Ok(Some(package))
}

fn is_kbc_path(path: &std::path::Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("kbc"))
}

fn validate_cheat_package_entries(
    cheats: &[emulator_contracts::EmulatorCheat],
    platform: Platform,
) -> Result<(), String> {
    if cheats.len() > 128 {
        return Err("O pacote excede 128 códigos.".into());
    }
    let mut ids = std::collections::HashSet::with_capacity(cheats.len());
    for cheat in cheats {
        if cheat.id.is_empty()
            || cheat.id.len() > 64
            || cheat.name.trim().is_empty()
            || cheat.name.len() > 64
            || cheat.code.trim().is_empty()
            || cheat.code.len() > 128
            || !ids.insert(cheat.id.as_str())
        {
            return Err("Pacote contém códigos inválidos ou IDs duplicados.".into());
        }
        let format_matches = match platform {
            Platform::Gb | Platform::Gbc => matches!(
                cheat.format,
                emulator_contracts::EmulatorCheatFormat::GameBoyAuto
                    | emulator_contracts::EmulatorCheatFormat::GameBoyGameShark
                    | emulator_contracts::EmulatorCheatFormat::GameBoyGameGenie
                    | emulator_contracts::EmulatorCheatFormat::GameBoyVba
            ),
            Platform::Gba => matches!(
                cheat.format,
                emulator_contracts::EmulatorCheatFormat::GameAdvanceAuto
                    | emulator_contracts::EmulatorCheatFormat::GameAdvanceCodeBreaker
                    | emulator_contracts::EmulatorCheatFormat::GameAdvanceGameShark
                    | emulator_contracts::EmulatorCheatFormat::GameAdvanceActionReplay
                    | emulator_contracts::EmulatorCheatFormat::GameAdvanceVba
            ),
        };
        if !format_matches {
            return Err("Pacote contém formato incompatível com o console.".into());
        }
    }
    Ok(())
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

fn write_with_rotating_backups(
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

#[tauri::command]
pub(crate) fn read_latest_frame(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> tauri::ipc::Response {
    let Some(frame) = runtime.take_latest_frame() else {
        return tauri::ipc::Response::new(Vec::<u8>::new());
    };
    let mut payload = Vec::with_capacity(28 + frame.rgba.len());
    payload.extend_from_slice(&frame.sequence.to_le_bytes());
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_micros() as u64;
    payload.extend_from_slice(&timestamp.to_le_bytes());
    payload.extend_from_slice(&frame.width.to_le_bytes());
    payload.extend_from_slice(&frame.height.to_le_bytes());
    payload.extend_from_slice(&frame.stride.to_le_bytes());
    payload.extend_from_slice(&frame.rgba);
    tauri::ipc::Response::new(payload)
}

#[tauri::command]
pub(crate) fn audio_diagnostics(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> emulator_contracts::AudioDiagnostics {
    runtime.audio_diagnostics()
}

#[tauri::command]
pub(crate) fn set_audio_volume(volume: f32, runtime: State<'_, emulator_runtime::EmulatorRuntime>) {
    runtime.set_audio_volume(volume);
}

#[tauri::command]
pub(crate) fn set_audio_muted(muted: bool, runtime: State<'_, emulator_runtime::EmulatorRuntime>) {
    runtime.set_audio_muted(muted);
}

#[tauri::command]
pub(crate) fn set_emulator_keys(
    keys: u32,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    runtime.set_keys(keys).map_err(|error| format!("{error:?}"))
}

pub(crate) fn minimum_header_size(platform: Platform) -> u64 {
    match platform {
        Platform::Gba => 0xC0,
        Platform::Gb | Platform::Gbc => 0x150,
    }
}

pub(crate) fn detect_platform(
    bytes: &[u8],
    extension_platform: Platform,
) -> Result<Platform, String> {
    match extension_platform {
        Platform::Gba if bytes.len() >= 0xC0 => Ok(Platform::Gba),
        Platform::Gba => Err("Cabeçalho GBA incompleto.".into()),
        Platform::Gb | Platform::Gbc if bytes.len() >= 0x150 => {
            let color_flag = bytes[0x143];
            Ok(
                if extension_platform == Platform::Gbc || color_flag & 0x80 != 0 {
                    Platform::Gbc
                } else {
                    Platform::Gb
                },
            )
        }
        Platform::Gb | Platform::Gbc => Err("Cabeçalho GB/GBC incompleto.".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::{
        SaveSlotFile, decode_save_state, encode_save_state, export_atomically, is_kbc_path,
        is_kbst_path, prune_slot_state_history, read_slot_metadata, rename_slot_metadata,
        valid_slot_id, valid_slot_state_file, validate_cheat_package_entries, validated_slot_name,
        write_with_rotating_backups,
    };
    use emulator_contracts::{Platform, SaveSlot};
    use std::{fs, time::SystemTime};

    #[test]
    fn save_writes_replace_current_file_and_rotate_recoverable_backups() {
        let unique = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .expect("system clock after epoch")
            .as_nanos();
        let directory =
            std::env::temp_dir().join(format!("kotobaboy-save-{}-{unique}", std::process::id()));
        fs::create_dir_all(&directory).expect("create temporary save directory");
        let target = directory.join("fixture.sram");

        write_with_rotating_backups(&directory, &target, b"one", 2).expect("first save");
        write_with_rotating_backups(&directory, &target, b"two", 2).expect("second save");
        write_with_rotating_backups(&directory, &target, b"three", 2).expect("third save");
        write_with_rotating_backups(&directory, &target, b"four", 2).expect("fourth save");

        assert_eq!(fs::read(&target).expect("current save"), b"four");
        assert_eq!(
            fs::read(directory.join("fixture.sram.bak1")).expect("latest backup"),
            b"three"
        );
        assert_eq!(
            fs::read(directory.join("fixture.sram.bak2")).expect("older backup"),
            b"two"
        );
        assert!(!directory.join("fixture.sram.tmp").exists());
        fs::remove_dir_all(directory).expect("remove temporary save directory");
    }

    #[test]
    fn pre_restore_backup_uses_the_pinned_rom_and_keeps_three_recoverable_generations() {
        let unique = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .expect("system clock after epoch")
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "kotobaboy-pre-restore-{}-{unique}",
            std::process::id()
        ));
        let recovery_directory = directory.join("recovery");
        let target = recovery_directory.join("before-slot-restore.state");
        let hash = "a".repeat(64);

        for generation in 1..=5 {
            let current = encode_save_state(&hash, format!("state-{generation}").as_bytes());
            write_with_rotating_backups(&recovery_directory, &target, &current, 3)
                .expect("write pre-restore backup");
        }

        assert_eq!(
            decode_save_state(&fs::read(&target).expect("latest backup"), &hash, false)
                .expect("latest schema"),
            b"state-5"
        );
        for (generation, backup) in [(4, "bak1"), (3, "bak2"), (2, "bak3")] {
            let path = recovery_directory.join(format!("before-slot-restore.state.{backup}"));
            assert_eq!(
                decode_save_state(&fs::read(path).expect("retained backup"), &hash, false)
                    .expect("backup schema"),
                format!("state-{generation}").as_bytes()
            );
        }
        assert!(
            !recovery_directory
                .join("before-slot-restore.state.bak4")
                .exists()
        );

        fs::remove_dir_all(directory).expect("remove temporary save directory");
    }

    #[test]
    fn slot_history_retention_keeps_the_latest_ten_exact_snapshots() {
        let unique = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .expect("system clock after epoch")
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "kotobaboy-slot-history-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&directory).expect("create temporary state directory");
        let hash = "b".repeat(64);
        for timestamp in 1..=12 {
            fs::write(
                directory.join(format!("slot-1-{timestamp}.state")),
                encode_save_state(&hash, format!("state-{timestamp}").as_bytes()),
            )
            .expect("write slot snapshot");
        }
        fs::write(directory.join("slot-2-1.state"), b"unrelated slot")
            .expect("write unrelated slot snapshot");

        prune_slot_state_history(&directory, "slot-1", 10).expect("prune old snapshots");

        assert!(!directory.join("slot-1-1.state").exists());
        assert!(!directory.join("slot-1-2.state").exists());
        for timestamp in 3..=12 {
            let snapshot = fs::read(directory.join(format!("slot-1-{timestamp}.state")))
                .expect("retained exact snapshot");
            assert_eq!(
                decode_save_state(&snapshot, &hash, false).expect("pinned snapshot"),
                format!("state-{timestamp}").as_bytes()
            );
        }
        assert_eq!(
            fs::read(directory.join("slot-2-1.state")).expect("unrelated slot remains"),
            b"unrelated slot"
        );

        fs::remove_dir_all(directory).expect("remove temporary state directory");
    }

    #[test]
    fn save_slot_paths_accept_only_fixed_ids_and_local_state_file_names() {
        assert!(valid_slot_id("slot-1"));
        assert!(valid_slot_id("slot-5"));
        assert!(!valid_slot_id("../slot-1"));
        assert!(!valid_slot_id("slot-6"));
        assert!(valid_slot_state_file("slot-2", "slot-2-123.state"));
        assert!(!valid_slot_state_file("slot-2", "../slot-2-123.state"));
        assert!(!valid_slot_state_file("slot-2", "slot-1-123.state"));
    }

    #[test]
    fn save_state_schema_checks_rom_and_pinned_core_and_allows_legacy_manual_load() {
        let hash = "a".repeat(64);
        let payload = encode_save_state(&hash, b"state-bytes");
        assert_eq!(
            decode_save_state(&payload, &hash, false).expect("current schema"),
            b"state-bytes"
        );
        assert!(decode_save_state(&payload, &"b".repeat(64), false).is_err());

        let mut incompatible_core = payload.clone();
        incompatible_core[69] = b'x';
        assert!(decode_save_state(&incompatible_core, &hash, false).is_err());

        let mut legacy = Vec::from(&b"KBST1"[..]);
        legacy.extend_from_slice(hash.as_bytes());
        legacy.extend_from_slice(b"legacy");
        assert_eq!(
            decode_save_state(&legacy, &hash, true).expect("manual legacy state"),
            b"legacy"
        );
        assert!(decode_save_state(&legacy, &hash, false).is_err());
    }

    #[test]
    fn slot_listing_recovers_previous_metadata_after_an_interrupted_replace() {
        let unique = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .expect("system clock after epoch")
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "kotobaboy-slot-recovery-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&directory).expect("create temporary slot directory");
        let hash = "c".repeat(64);
        let state_file = "slot-1-123.state";
        fs::write(
            directory.join(state_file),
            encode_save_state(&hash, b"state"),
        )
        .expect("write slot state");
        let metadata = SaveSlotFile {
            schema_version: 1,
            slot: SaveSlot {
                id: "slot-1".into(),
                name: "Ponto 1".into(),
                rom_sha256: hash.clone(),
                saved_at: "1230000000000000000".into(),
                width: Platform::Gb.framebuffer_size().0,
                height: Platform::Gb.framebuffer_size().1,
                thumbnail_png: b"\x89PNG\r\n\x1a\n".to_vec(),
            },
            state_file: state_file.into(),
        };
        let encoded = serde_json::to_vec(&metadata).expect("serialize previous slot metadata");
        fs::write(directory.join("slot-1.json.bak1"), encoded).expect("write recoverable metadata");
        fs::write(directory.join("slot-1.json"), b"interrupted json")
            .expect("write damaged current metadata");

        let restored = read_slot_metadata(&directory, "slot-1", &hash)
            .expect("read slot metadata")
            .expect("recover previous slot");
        assert_eq!(restored.slot.id, "slot-1");

        fs::remove_dir_all(directory).expect("remove temporary slot directory");
    }

    #[test]
    fn slot_name_validation_trims_and_rejects_invalid_names() {
        assert_eq!(validated_slot_name("  Capítulo 2  ").unwrap(), "Capítulo 2");
        assert_eq!(
            validated_slot_name(&"日".repeat(40)).unwrap(),
            "日".repeat(40)
        );
        assert!(validated_slot_name("  ").is_err());
        assert!(validated_slot_name(&"x".repeat(41)).is_err());
        assert!(validated_slot_name("Parte\n2").is_err());
    }

    #[test]
    fn renaming_a_slot_preserves_its_state_file_and_thumbnail() {
        let unique = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .expect("system clock after epoch")
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "kotobaboy-slot-rename-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&directory).expect("create temporary slot directory");
        let hash = "d".repeat(64);
        let state_file = "slot-2-456.state";
        let state_bytes = encode_save_state(&hash, b"unchanged state bytes");
        fs::write(directory.join(state_file), &state_bytes).expect("write slot state");
        let original = SaveSlotFile {
            schema_version: 1,
            slot: SaveSlot {
                id: "slot-2".into(),
                name: "Ponto 2".into(),
                rom_sha256: hash.clone(),
                saved_at: "4560000000000000000".into(),
                width: Platform::Gb.framebuffer_size().0,
                height: Platform::Gb.framebuffer_size().1,
                thumbnail_png: b"\x89PNG\r\n\x1a\n".to_vec(),
            },
            state_file: state_file.into(),
        };
        fs::write(
            directory.join("slot-2.json"),
            serde_json::to_vec(&original).expect("serialize slot metadata"),
        )
        .expect("write slot metadata");

        let renamed = rename_slot_metadata(&directory, "slot-2", &hash, " Capítulo final ")
            .expect("rename slot");

        assert_eq!(renamed.name, "Capítulo final");
        let stored = read_slot_metadata(&directory, "slot-2", &hash)
            .expect("list renamed slot")
            .expect("renamed slot remains available");
        assert_eq!(stored.slot.name, "Capítulo final");
        assert_eq!(stored.state_file, state_file);
        assert_eq!(stored.slot.thumbnail_png, original.slot.thumbnail_png);
        assert_eq!(fs::read(directory.join(state_file)).unwrap(), state_bytes);
        fs::remove_dir_all(directory).expect("remove temporary slot directory");
    }

    #[test]
    fn renaming_recovers_from_valid_metadata_backup_before_replacing_it() {
        let unique = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .expect("system clock after epoch")
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "kotobaboy-slot-rename-recovery-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&directory).expect("create temporary slot directory");
        let hash = "e".repeat(64);
        let state_file = "slot-3-789.state";
        let state_bytes = encode_save_state(&hash, b"recoverable state");
        fs::write(directory.join(state_file), &state_bytes).expect("write slot state");
        let previous = SaveSlotFile {
            schema_version: 1,
            slot: SaveSlot {
                id: "slot-3".into(),
                name: "Nome anterior".into(),
                rom_sha256: hash.clone(),
                saved_at: "7890000000000000000".into(),
                width: Platform::Gb.framebuffer_size().0,
                height: Platform::Gb.framebuffer_size().1,
                thumbnail_png: b"\x89PNG\r\n\x1a\n".to_vec(),
            },
            state_file: state_file.into(),
        };
        fs::write(
            directory.join("slot-3.json.bak1"),
            serde_json::to_vec(&previous).expect("serialize recoverable metadata"),
        )
        .expect("write metadata backup");
        fs::write(directory.join("slot-3.json"), b"interrupted metadata")
            .expect("write invalid primary metadata");

        let renamed = rename_slot_metadata(&directory, "slot-3", &hash, "Nome recuperado")
            .expect("rename recovered slot");

        assert_eq!(renamed.name, "Nome recuperado");
        assert_eq!(
            read_slot_metadata(&directory, "slot-3", &hash)
                .expect("read renamed metadata")
                .expect("renamed metadata exists")
                .state_file,
            state_file
        );
        assert_eq!(fs::read(directory.join(state_file)).unwrap(), state_bytes);
        fs::remove_dir_all(directory).expect("remove temporary slot directory");
    }

    #[test]
    fn export_replaces_existing_file_without_leaving_temp_or_backup_files() {
        let unique = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .expect("system clock after epoch")
            .as_nanos();
        let directory =
            std::env::temp_dir().join(format!("kotobaboy-export-{}-{unique}", std::process::id()));
        fs::create_dir_all(&directory).expect("create temporary export directory");
        let target = directory.join("state.kbst");
        export_atomically(&target, b"first").expect("first export");
        export_atomically(&target, b"second").expect("replace existing export");
        assert_eq!(fs::read(&target).expect("exported state"), b"second");
        assert!(!directory.join("state.kbst.tmp").exists());
        assert!(!directory.join("state.kbst.bak").exists());
        assert!(is_kbst_path(&target));
        assert!(!is_kbst_path(&directory.join("state.zip")));
        fs::remove_dir_all(directory).expect("remove temporary export directory");
    }

    #[test]
    fn cheat_packages_validate_schema_platform_ids_and_extension() {
        let gb_cheat = emulator_contracts::EmulatorCheat {
            id: "health".into(),
            name: "Health".into(),
            code: "C000:42".into(),
            format: emulator_contracts::EmulatorCheatFormat::GameBoyVba,
            origin: emulator_contracts::EmulatorCheatOrigin::Manual,
            enabled: false,
        };
        assert!(
            validate_cheat_package_entries(std::slice::from_ref(&gb_cheat), Platform::Gb).is_ok()
        );
        assert!(
            validate_cheat_package_entries(std::slice::from_ref(&gb_cheat), Platform::Gba).is_err()
        );
        assert!(is_kbc_path(std::path::Path::new("profile.KBC")));
        assert!(!is_kbc_path(std::path::Path::new("profile.json")));

        let package = emulator_contracts::EmulatorCheatPackage {
            schema_version: 1,
            platform: Platform::Gb,
            cheats: vec![gb_cheat],
        };
        let encoded = serde_json::to_vec(&package).expect("serialize local cheat package");
        let decoded: emulator_contracts::EmulatorCheatPackage =
            serde_json::from_slice(&encoded).expect("parse local cheat package");
        assert_eq!(decoded.schema_version, 1);
        assert_eq!(decoded.platform, Platform::Gb);
    }
}

#[cfg(test)]
mod recording_tests {
    use super::RecordingStorage;
    use std::fs;
    use std::sync::atomic::{AtomicU64, Ordering};

    static TEST_DIRECTORY_ID: AtomicU64 = AtomicU64::new(0);

    fn test_directory() -> std::path::PathBuf {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "kotobaboy-recording-{}-{unique}-{}",
            std::process::id(),
            TEST_DIRECTORY_ID.fetch_add(1, Ordering::Relaxed),
        ));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn webm_recording_streams_chunks_and_rotates_existing_target() {
        let directory = test_directory();
        let target = directory.join("capture.webm");
        fs::write(&target, b"previous recording").unwrap();
        let storage = RecordingStorage::default();
        let session = storage.start_target(target.clone()).unwrap();
        assert_eq!(storage.append_chunk(&session, &[0x1A, 0x45]).unwrap(), 2);
        assert_eq!(
            storage
                .append_chunk(&session, &[0xDF, 0xA3, 1, 2, 3])
                .unwrap(),
            7
        );
        assert_eq!(
            storage.finish(&session).unwrap(),
            Some(target.display().to_string())
        );
        assert_eq!(
            fs::read(&target).unwrap(),
            [0x1A, 0x45, 0xDF, 0xA3, 1, 2, 3]
        );
        assert_eq!(
            fs::read(directory.join("capture.webm.bak1")).unwrap(),
            b"previous recording"
        );
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn invalid_encoder_header_cannot_replace_target_and_cancel_removes_partial() {
        let directory = test_directory();
        let target = directory.join("capture.webm");
        fs::write(&target, b"previous").unwrap();
        let storage = RecordingStorage::default();
        let invalid = storage.start_target(target.clone()).unwrap();
        storage.append_chunk(&invalid, b"not webm").unwrap();
        assert!(storage.finish(&invalid).is_err());
        assert_eq!(fs::read(&target).unwrap(), b"previous");

        let cancelled = storage.start_target(target.clone()).unwrap();
        let temporary = target.with_file_name(format!(".kotobaboy.{cancelled}.partial"));
        assert!(temporary.exists());
        storage.cancel(&cancelled).unwrap();
        assert!(!temporary.exists());
        assert!(storage.append_chunk(&cancelled, b"late chunk").is_err());
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn recording_rejects_wrong_extension_and_overlarge_chunks() {
        let directory = test_directory();
        let storage = RecordingStorage::default();
        assert!(storage.start_target(directory.join("capture.mp4")).is_err());
        let session = storage
            .start_target(directory.join("capture.webm"))
            .unwrap();
        assert!(
            storage
                .append_chunk(&session, &vec![0; super::MAX_RECORDING_CHUNK_BYTES + 1])
                .is_err()
        );
        storage.cancel(&session).unwrap();
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn failed_finalize_removes_temporary_file_and_preserves_previous_target() {
        let directory = test_directory();
        let target = directory.join("capture.webm");
        let backup = directory.join("capture.webm.bak1");
        fs::write(&target, b"previous recording").unwrap();
        fs::create_dir(&backup).unwrap();
        let storage = RecordingStorage::default();
        let session = storage.start_target(target.clone()).unwrap();
        let temporary = target.with_file_name(format!(".kotobaboy.{session}.partial"));
        storage
            .append_chunk(&session, &[0x1A, 0x45, 0xDF, 0xA3, 1])
            .unwrap();

        assert!(storage.finish(&session).is_err());
        assert!(!temporary.exists());
        assert_eq!(fs::read(&target).unwrap(), b"previous recording");
        fs::remove_dir_all(directory).unwrap();
    }
}
