#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{State, WebviewWindow};

mod commands;
use emulator_contracts::{EmulatorCapabilities, EmulatorStatus, Support};
use serde::Serialize;
use tauri::Manager;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct HealthResponse {
    app_version: &'static str,
    platform: &'static str,
    services: ServiceHealth,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ServiceHealth {
    emulator: String,
    ocr: String,
    language_data: String,
    session_state: String,
}

#[tauri::command]
fn health(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
    ocr: State<'_, kotobaboy_ocr_runtime::OcrRuntime>,
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> HealthResponse {
    let state = runtime.status();
    HealthResponse {
        app_version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
        services: ServiceHealth {
            emulator: "ready".into(),
            ocr: if ocr.is_configured() {
                "ready"
            } else {
                "unavailable"
            }
            .into(),
            language_data: if language.is_ready() {
                "ready"
            } else {
                "unavailable"
            }
            .into(),
            session_state: format!("{:?}", state.state).to_lowercase(),
        },
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeStatus {
    status: EmulatorStatus,
    capabilities: EmulatorCapabilities,
    modified_session: bool,
}

#[tauri::command]
fn current_window_label(window: WebviewWindow) -> String {
    window.label().to_owned()
}

#[tauri::command]
fn emulator_status(runtime: State<'_, emulator_runtime::EmulatorRuntime>) -> RuntimeStatus {
    RuntimeStatus {
        status: runtime.status(),
        capabilities: EmulatorCapabilities {
            gb: true,
            gbc: true,
            gba: true,
            audio_output: Support::Ready,
            save_states: Support::Ready,
            memory_domains: Support::Ready,
        },
        modified_session: runtime.modified_session(),
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(emulator_runtime::EmulatorRuntime::start())
        .manage(commands::companion::CompanionSharedState::default())
        .manage(commands::emulator::RecordingStorage::default())
        .manage(commands::study::translation::TranslationJobs::default())
        .on_window_event(|window, event| {
            if window.label() == "main"
                && let tauri::WindowEvent::CloseRequested { api, .. } = event
            {
                api.prevent_close();
                let runtime = window
                    .app_handle()
                    .state::<emulator_runtime::EmulatorRuntime>();
                let _ = commands::emulator::save_state::flush_sram_to_disk(
                    window.app_handle(),
                    &runtime,
                );
                let session = window.app_handle().state::<commands::study::AppSession>();
                let storage = window.app_handle().state::<kotobaboy_storage::AppStorage>();
                let _ = session.end_game_session(&storage, "app-closed");
                if let Some(companion) = window.app_handle().get_webview_window("companion") {
                    let _ = companion.destroy();
                }
                let _ = window.destroy();
            }
        })
        .setup(|app| {
            app.manage(commands::study::new_app_session());
            let data_dir =
                commands::resolve_app_data_dir(app.handle()).map_err(std::io::Error::other)?;
            let cache_dir =
                commands::resolve_app_cache_dir(app.handle()).map_err(std::io::Error::other)?;
            let database = data_dir.join("kotobaboy.sqlite3");
            let storage = kotobaboy_storage::AppStorage::open(database)
                .map_err(|error| std::io::Error::other(error.to_string()))?;
            if commands::ocr::prune_unreferenced_captures(app.handle(), &storage).is_err() {
                eprintln!("Nao foi possivel limpar arquivos de captura OCR sem referencia.");
            }
            app.manage(storage);
            let language_path = data_dir.join("language-data.sqlite3");
            app.manage(kotobaboy_storage::LanguageDatabase::open_optional(
                language_path,
            ));
            let crop_cache = cache_dir.join("ocr-crops");
            app.manage(kotobaboy_ocr_runtime::OcrRuntime::from_environment(
                crop_cache,
            ));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            health,
            emulator_status,
            commands::companion::open_companion_window,
            commands::companion::publish_companion_state,
            commands::companion::get_companion_state,
            current_window_label,
            commands::library::select_and_load_rom,
            commands::library::library_games,
            commands::library::remove_library_game,
            commands::library::launch_catalog_game,
            commands::study::dialogue::save_dialog,
            commands::study::dialogue::save_translation,
            commands::study::dialogue::save_translation_revision,
            commands::study::dialogue::restore_translation_revision,
            commands::study::knowledge::list_glossary,
            commands::study::knowledge::save_glossary_entry,
            commands::study::knowledge::remove_glossary_entry,
            commands::study::knowledge::import_glossary_entries,
            commands::study::knowledge::list_knowledge_entities,
            commands::study::knowledge::list_knowledge_assertions,
            commands::study::knowledge::list_speaker_profiles,
            commands::study::knowledge::save_speaker_profile,
            commands::study::knowledge::list_dialog_speaker_assignments,
            commands::study::knowledge::list_dialog_speaker_assignment_history,
            commands::study::knowledge::assign_dialog_speaker,
            commands::study::knowledge::list_knowledge_assertion_revisions,
            commands::study::knowledge::save_knowledge_entity,
            commands::study::knowledge::merge_knowledge_entities,
            commands::study::knowledge::split_knowledge_entity,
            commands::study::knowledge::list_knowledge_assertion_conflicts,
            commands::study::knowledge::flag_knowledge_assertion_conflict,
            commands::study::knowledge::resolve_knowledge_assertion_conflict,
            commands::study::knowledge::save_knowledge_assertion,
            commands::study::knowledge::revise_knowledge_assertion,
            commands::study::knowledge::archive_knowledge_assertion,
            commands::study::knowledge::restore_knowledge_assertion_revision,
            commands::study::knowledge::retrieve_story_context,
            commands::study::current_app_session,
            commands::study::reading::list_learner_profiles,
            commands::study::reading::save_reading_capture,
            commands::study::reading::list_reading_captures,
            commands::study::reading::delete_reading_capture,
            commands::study::reading::save_reading_position,
            commands::study::reading::get_reading_position,
            commands::study::learning::create_learner_profile,
            commands::study::learning::delete_learner_profile,
            commands::study::learning::record_learning_evidence,
            commands::study::learning::learning_estimates,
            commands::study::learning::list_learning_evidence,
            commands::study::learning::set_learning_evidence_excluded,
            commands::study::learning::export_knowledge_profile,
            commands::study::learning::import_knowledge_profile,
            commands::study::learning::learning_profile_settings,
            commands::study::learning::set_learning_profile_settings,
            commands::study::learning::daily_learning_analytics,
            commands::study::learning::daily_learning_analytics_for_windows,
            commands::study::learning::daily_review_goal,
            commands::study::learning::set_daily_review_goal,
            commands::study::study_cards::save_study_card,
            commands::study::study_cards::import_study_cards,
            commands::study::study_cards::merge_mobile_study_backup,
            commands::study::study_cards::list_due_study_cards,
            commands::study::study_cards::list_study_cards,
            commands::study::study_cards::set_study_card_suspended,
            commands::study::study_cards::set_study_card_archived,
            commands::study::study_cards::list_corrected_study_sources,
            commands::study::study_cards::record_study_attempt,
            commands::study::study_cards::list_study_attempts,
            commands::study::study_cards::save_kanji_handwriting_attempt,
            commands::study::study_cards::list_kanji_handwriting_attempts,
            commands::study::study_cards::delete_kanji_handwriting_attempt,
            commands::study::study_cards::review_study_card,
            commands::study::timeline::list_adventure_timeline,
            commands::study::timeline::list_adventure_sessions,
            commands::study::timeline::record_emulator_timeline_event,
            commands::study::timeline::save_personal_note,
            commands::study::timeline::remove_personal_note,
            commands::study::timeline::save_context_bookmark,
            commands::study::timeline::remove_context_bookmark,
            commands::study::dialogue::list_dialogs,
            commands::study::dialogue::list_companion_dialogs,
            commands::study::dialogue::correct_dialog,
            commands::study::dialogue::remove_dialog,
            commands::ocr::store_capture_png,
            commands::vocabulary::save_vocabulary,
            commands::vocabulary::list_vocabulary,
            commands::vocabulary::remove_vocabulary,
            commands::study::japanese::analyze_japanese,
            commands::study::japanese::analyze_game_corpus,
            commands::study::japanese::analyze_japanese_grammar,
            commands::study::japanese::grammar_ruleset_version,
            commands::study::japanese::language_data_release,
            commands::study::japanese::lookup_japanese_word,
            commands::study::japanese::lookup_kanji,
            commands::study::japanese::lookup_kanji_strokes,
            commands::study::translation::local_ollama_models,
            commands::study::translation::companion_chat_locally,
            commands::study::translation::cancel_companion_chat,
            commands::study::translation::translate_locally,
            commands::study::translation::cancel_translation,
            commands::components::resource_usage,
            commands::backup::create_database_backup,
            commands::backup::inspect_database_backup,
            commands::backup::restore_database_backup,
            commands::backup::prune_pre_restore_backups,
            commands::ocr::ocr_status,
            commands::ocr::cancel_ocr,
            commands::ocr::recognize_crop,
            commands::emulator::pause_emulator,
            commands::emulator::resume_emulator,
            commands::emulator::reset_emulator,
            commands::emulator::advance_emulator_frame,
            commands::emulator::read_emulator_memory,
            commands::emulator::set_emulator_speed,
            commands::emulator::set_emulator_rewind_policy,
            commands::emulator::rewind_emulator,
            commands::emulator::save_state::save_state,
            commands::emulator::save_state::load_state,
            commands::emulator::save_state::quick_resume_available,
            commands::emulator::save_state::export_save_state,
            commands::emulator::save_state::import_save_state,
            commands::emulator::save_state::list_state_slots,
            commands::emulator::save_state::save_state_slot,
            commands::emulator::save_state::rename_state_slot,
            commands::emulator::save_state::load_state_slot,
            commands::emulator::save_state::load_adventure_snapshot,
            commands::emulator::save_state::flush_sram,
            commands::emulator::cheats::set_emulator_cheats,
            commands::emulator::cheats::export_cheat_package,
            commands::emulator::cheats::import_cheat_package,
            commands::emulator::read_latest_frame,
            commands::emulator::audio_diagnostics,
            commands::emulator::set_audio_volume,
            commands::emulator::set_audio_muted,
            commands::emulator::set_emulator_keys,
            commands::emulator::recording::begin_video_recording,
            commands::emulator::recording::append_video_recording_chunk,
            commands::emulator::recording::finish_video_recording,
            commands::emulator::recording::cancel_video_recording
        ])
        .run(tauri::generate_context!())
        .expect("failed to run KotobaBoy desktop application");
}

#[cfg(test)]
mod tests {
    use crate::commands::{
        emulator::{detect_platform, minimum_header_size},
        ocr::{persist_capture_png, prune_capture_directory, remove_local_capture_from},
    };
    use emulator_contracts::{AudioDiagnostics, Platform};
    use std::{collections::HashSet, fs, time::Duration};

    fn test_directory(label: &str) -> std::path::PathBuf {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path =
            std::env::temp_dir().join(format!("kotobaboy-{label}-{}-{unique}", std::process::id()));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn platform_detection_uses_header_and_extension() {
        let mut rom = vec![0; 0x150];
        assert_eq!(detect_platform(&rom, Platform::Gb).unwrap(), Platform::Gb);
        rom[0x143] = 0x80;
        assert_eq!(detect_platform(&rom, Platform::Gb).unwrap(), Platform::Gbc);
        assert_eq!(detect_platform(&rom, Platform::Gba).unwrap(), Platform::Gba);
        assert_eq!(minimum_header_size(Platform::Gba), 0xC0);
    }

    #[test]
    fn audio_diagnostics_serialize_native_output_state() {
        let audio = AudioDiagnostics {
            sample_rate_hz: 96_000,
            channels: 2,
            produced_frames: 96,
            dropped_frames: 0,
            non_silent_samples: 192,
            device_name: Some("Default output".into()),
            output_sample_rate_hz: Some(48_000),
            output_channels: Some(2),
            stream_active: true,
            callback_frames: 48,
            underrun_frames: 0,
            buffer_capacity_frames: 16_384,
            buffer_occupancy_frames: 24,
            output_error: None,
        };
        let value = serde_json::to_value(audio).unwrap();
        assert_eq!(value["sampleRateHz"], 96_000);
        assert_eq!(value["outputSampleRateHz"], 48_000);
        assert_eq!(value["streamActive"], true);
        assert_eq!(value["callbackFrames"], 48);
        assert_eq!(value["underrunFrames"], 0);
    }

    #[test]
    fn deleting_a_capture_rejects_path_input_and_removes_only_hash_named_file() {
        let directory = test_directory("capture-delete");
        let hash = "a".repeat(64);
        let image = directory.join(format!("{hash}.png"));
        fs::write(&image, b"local capture").unwrap();
        assert!(remove_local_capture_from(&directory, "../outside").is_err());
        assert!(image.exists());
        remove_local_capture_from(&directory, &hash).unwrap();
        assert!(!image.exists());
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn capture_png_storage_is_content_addressed_and_idempotent() {
        let directory = test_directory("capture-store");
        let png = include_bytes!("../tests/fixtures/capture.png");
        let hash = persist_capture_png(&directory, png).unwrap();
        assert_eq!(hash.len(), 64);
        let stored = directory.join(format!("{hash}.png"));
        assert_eq!(fs::read(&stored).unwrap(), png);
        assert_eq!(persist_capture_png(&directory, png).unwrap(), hash);
        assert!(persist_capture_png(&directory, b"not a PNG").is_err());
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn startup_pruning_removes_only_stale_orphan_captures_and_temps() {
        let directory = test_directory("capture-prune");
        let orphan_hash = "b".repeat(64);
        let referenced_hash = "c".repeat(64);
        let temp_hash = "d".repeat(64);
        let malformed_unicode = format!("{}.png", "é".repeat(32));
        let orphan = directory.join(format!("{orphan_hash}.png"));
        let referenced = directory.join(format!("{referenced_hash}.png"));
        let temporary = directory.join(format!("{temp_hash}.tmp"));
        let malformed = directory.join(malformed_unicode);
        for path in [&orphan, &referenced, &temporary, &malformed] {
            fs::write(path, b"fixture").unwrap();
        }
        let references = HashSet::from([referenced_hash]);
        prune_capture_directory(&directory, &references, Duration::ZERO).unwrap();
        assert!(!orphan.exists());
        assert!(referenced.exists());
        assert!(!temporary.exists());
        assert!(malformed.exists());
        fs::remove_dir_all(directory).unwrap();
    }
}
