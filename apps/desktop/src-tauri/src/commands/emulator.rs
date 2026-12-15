use emulator_contracts::Platform;
use serde::{Deserialize, Serialize};
use std::fs;
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

pub(crate) mod cheats;
pub(crate) mod recording;
pub(crate) mod save_state;
pub(crate) use recording::RecordingStorage;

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
pub(crate) fn read_emulator_memory(
    domain: String,
    offset: u32,
    length: u32,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<Vec<u8>, String> {
    let parsed_domain = match domain.as_str() {
        "wram" => emulator_runtime::MemoryDomain::Wram,
        "iwram" => emulator_runtime::MemoryDomain::Iwram,
        "vram" => emulator_runtime::MemoryDomain::Vram,
        "oam" => emulator_runtime::MemoryDomain::Oam,
        _ => return Err("Domínio de memória inválido.".into()),
    };
    if length == 0 || length > 512 {
        return Err("Leitura limitada a 1–512 bytes por consulta.".into());
    }
    runtime
        .read_memory(parsed_domain, offset, length)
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
    use super::save_state::export_atomically;
    use super::save_state::{
        SaveSlotFile, decode_save_state, encode_save_state, is_kbst_path, prune_slot_state_history,
        read_slot_metadata, rename_slot_metadata, valid_slot_id, valid_slot_state_file,
        validated_slot_name, write_with_rotating_backups,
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
}
