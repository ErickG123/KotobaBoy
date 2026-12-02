use emulator_contracts::Platform;
use std::fs;
use tauri::{Manager, State};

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
    let mut payload = Vec::with_capacity(69 + bytes.len());
    payload.extend_from_slice(b"KBST1");
    payload.extend_from_slice(hash.as_bytes());
    payload.extend_from_slice(&bytes);
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("states");
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let target = directory.join(format!("{hash}.state"));
    let temporary = directory.join(format!("{hash}.state.tmp"));
    fs::write(&temporary, payload).map_err(|error| error.to_string())?;
    fs::rename(temporary, target).map_err(|error| error.to_string())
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
    if payload.len() < 69 || &payload[..5] != b"KBST1" || &payload[5..69] != hash.as_bytes() {
        return Err("Save state inválido ou pertence a outro jogo.".into());
    }
    runtime
        .load_state(payload[69..].to_vec())
        .map_err(|error| format!("{error:?}"))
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
    let temporary = directory.join(format!("{}.sram.tmp", identity.sha256));
    let mut payload = Vec::with_capacity(69 + sram.len());
    payload.extend_from_slice(b"KBSA1");
    payload.extend_from_slice(identity.sha256.as_bytes());
    payload.extend_from_slice(&sram);
    fs::write(&temporary, payload).map_err(|error| error.to_string())?;
    fs::rename(temporary, target).map_err(|error| error.to_string())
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
pub(crate) fn read_audio_samples(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> tauri::ipc::Response {
    let samples = runtime.take_audio_samples();
    tauri::ipc::Response::new(serialize_audio_samples(
        emulator_mgba::MgbaCore::audio_sample_rate_hz(),
        &samples,
    ))
}

pub(crate) fn serialize_audio_samples(sample_rate_hz: u32, samples: &[i16]) -> Vec<u8> {
    let mut payload = Vec::with_capacity(4 + samples.len() * 2);
    payload.extend_from_slice(&sample_rate_hz.to_le_bytes());
    for sample in samples {
        payload.extend_from_slice(&sample.to_le_bytes());
    }
    payload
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
