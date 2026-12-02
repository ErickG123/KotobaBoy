#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    collections::{HashMap, HashSet},
    fs,
    path::Path,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
};

use emulator_contracts::{EmulatorCapabilities, EmulatorStatus, Platform, RomIdentity, Support};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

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
            memory_domains: Support::Unavailable,
        },
    }
}

#[tauri::command]
fn select_and_load_rom(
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
    Ok(identity)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GameSummary {
    sha256: String,
    platform: String,
    file_name: String,
    size_bytes: u64,
    available: bool,
}

#[tauri::command]
fn library_games(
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
fn remove_library_game(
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

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DialogSummary {
    id: i64,
    game_sha256: String,
    raw_text: String,
    corrected_text: Option<String>,
    ocr_model: Option<String>,
    crop_sha256: Option<String>,
    roi_x: Option<u32>,
    roi_y: Option<u32>,
    roi_width: Option<u32>,
    roi_height: Option<u32>,
    frame_width: Option<u32>,
    frame_height: Option<u32>,
    preprocessing: Option<String>,
    ocr_elapsed_ms: Option<u64>,
    captured_at: i64,
    translations: Vec<TranslationSummary>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct OcrCaptureInput {
    crop_sha256: String,
    roi_x: u32,
    roi_y: u32,
    roi_width: u32,
    roi_height: u32,
    frame_width: u32,
    frame_height: u32,
    preprocessing: String,
    ocr_elapsed_ms: u64,
}

impl From<OcrCaptureInput> for kotobaboy_storage::OcrCaptureMetadata {
    fn from(input: OcrCaptureInput) -> Self {
        Self {
            crop_sha256: input.crop_sha256,
            roi_x: input.roi_x,
            roi_y: input.roi_y,
            roi_width: input.roi_width,
            roi_height: input.roi_height,
            frame_width: input.frame_width,
            frame_height: input.frame_height,
            preprocessing: input.preprocessing,
            ocr_elapsed_ms: input.ocr_elapsed_ms,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct VocabularySummary {
    id: i64,
    game_sha256: Option<String>,
    surface: String,
    lemma: Option<String>,
    reading: Option<String>,
    source_phrase: Option<String>,
    created_at: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct TranslationSummary {
    provider: String,
    model: String,
    provider_version: String,
    context: String,
    translated_text: String,
    created_at: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct TokenSummary {
    surface: String,
    dictionary_version: String,
    start_byte: usize,
    end_byte: usize,
    start_utf16: usize,
    end_utf16: usize,
    lemma: Option<String>,
    reading: Option<String>,
    part_of_speech: Option<String>,
    conjugation_type: Option<String>,
    conjugation_form: Option<String>,
    grammar_hints: Vec<GrammarHintSummary>,
    estimated_jlpt: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GrammarHintSummary {
    rule_id: String,
    description_pt_br: String,
    ruleset_version: String,
}

#[tauri::command]
fn local_ollama_models() -> Result<Vec<String>, String> {
    use kotobaboy_translation_runtime::{
        OllamaLocalProvider, TranslationProvider, TranslationStatus,
    };
    let provider = OllamaLocalProvider;
    match provider.status()? {
        TranslationStatus::Ready => provider.list_models(),
        TranslationStatus::Unavailable | TranslationStatus::Disabled => Ok(Vec::new()),
    }
}

#[derive(Default)]
struct TranslationJobs(Mutex<TranslationJobRegistry>);

#[derive(Default)]
struct TranslationJobRegistry {
    active: HashMap<String, Arc<AtomicBool>>,
    cancelled_before_start: HashSet<String>,
}

struct AppSession(String);

fn new_app_session() -> String {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    format!("{:x}-{:x}", std::process::id(), nanos)
}

fn valid_translation_request_id(request_id: &str) -> bool {
    !request_id.is_empty()
        && request_id.len() <= 128
        && request_id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || character == '-')
}

#[tauri::command]
fn translate_locally(
    text: String,
    model: String,
    request_id: String,
    include_context: bool,
    app: tauri::AppHandle,
) -> Result<kotobaboy_translation_runtime::Translation, String> {
    if !valid_translation_request_id(&request_id) {
        return Err("Identificador de tradução inválido.".into());
    }
    let jobs = app.state::<TranslationJobs>();
    let runtime = app.state::<emulator_runtime::EmulatorRuntime>();
    let storage = app.state::<kotobaboy_storage::AppStorage>();
    let session = app.state::<AppSession>();
    let cancellation = Arc::new(AtomicBool::new(false));
    {
        let mut registry = jobs
            .0
            .lock()
            .map_err(|_| "Estado de tradução indisponível.".to_owned())?;
        if registry.active.contains_key(&request_id) {
            return Err("Já existe uma tradução com este identificador.".into());
        }
        if registry.cancelled_before_start.remove(&request_id) {
            cancellation.store(true, Ordering::Release);
        }
        registry
            .active
            .insert(request_id.clone(), Arc::clone(&cancellation));
    }
    let result = (|| {
        let context = if include_context {
            let game_sha256 = runtime
                .status()
                .rom
                .ok_or_else(|| "Carregue um jogo para usar contexto da sessão.".to_owned())?
                .sha256;
            storage
                .recent_translation_context(&game_sha256, &session.0)
                .map_err(|error| error.to_string())?
        } else {
            String::new()
        };
        if cancellation.load(Ordering::Acquire) {
            return Err("Tradução cancelada.".into());
        }
        let provider_name = "Ollama local (127.0.0.1)";
        let provider_version = kotobaboy_translation_runtime::OLLAMA_PROVIDER_VERSION;
        if let Some(cached_text) = storage
            .cached_translation(&text, &context, provider_name, &model, provider_version)
            .map_err(|error| error.to_string())?
        {
            return Ok(kotobaboy_translation_runtime::Translation {
                uncertain: cached_text.contains("[incerto]"),
                text: cached_text,
                model: model.clone(),
                provider: provider_name.into(),
                provider_version: provider_version.into(),
                context,
            });
        }
        use kotobaboy_translation_runtime::TranslationProvider;
        kotobaboy_translation_runtime::OllamaLocalProvider.translate(
            &text,
            &model,
            &context,
            &cancellation,
        )
    })();
    if let Ok(mut registry) = jobs.0.lock() {
        registry.active.remove(&request_id);
        registry.cancelled_before_start.remove(&request_id);
    }
    result
}

#[tauri::command]
fn cancel_translation(
    request_id: String,
    jobs: State<'_, TranslationJobs>,
) -> Result<bool, String> {
    if !valid_translation_request_id(&request_id) {
        return Err("Identificador de tradução inválido.".into());
    }
    let mut registry = jobs
        .0
        .lock()
        .map_err(|_| "Estado de tradução indisponível.".to_owned())?;
    if let Some(cancellation) = registry.active.get(&request_id) {
        cancellation.store(true, Ordering::Release);
        Ok(true)
    } else {
        if registry.cancelled_before_start.len() < 64 {
            registry.cancelled_before_start.insert(request_id);
            Ok(true)
        } else {
            Ok(false)
        }
    }
}

#[tauri::command]
fn analyze_japanese(text: String) -> Result<Vec<TokenSummary>, String> {
    kotobaboy_japanese_nlp::analyze(&text)
        .map(|tokens| {
            tokens
                .into_iter()
                .map(|token| TokenSummary {
                    surface: token.surface,
                    dictionary_version: token.dictionary_version.to_owned(),
                    start_byte: token.start_byte,
                    end_byte: token.end_byte,
                    start_utf16: token.start_utf16,
                    end_utf16: token.end_utf16,
                    lemma: token.lemma,
                    reading: token.reading,
                    part_of_speech: token.part_of_speech,
                    conjugation_type: token.conjugation_type,
                    conjugation_form: token.conjugation_form,
                    grammar_hints: token
                        .grammar_hints
                        .into_iter()
                        .map(|hint| GrammarHintSummary {
                            rule_id: hint.rule_id,
                            description_pt_br: hint.description_pt_br,
                            ruleset_version: hint.ruleset_version.to_owned(),
                        })
                        .collect(),
                    estimated_jlpt: token.estimated_jlpt,
                })
                .collect()
        })
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn language_data_release(
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Option<String>, String> {
    language.release().map_err(|error| error.to_string())
}

#[tauri::command]
fn lookup_japanese_word(
    term: String,
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Vec<DictionaryWord>, String> {
    language
        .lookup_words(&term, 10)
        .map(|words| {
            words
                .into_iter()
                .map(|word| {
                    let forms = word["kanji"]
                        .as_array()
                        .into_iter()
                        .flatten()
                        .filter_map(|item| item["text"].as_str().map(str::to_owned))
                        .chain(
                            word["kana"]
                                .as_array()
                                .into_iter()
                                .flatten()
                                .filter_map(|item| item["text"].as_str().map(str::to_owned)),
                        )
                        .collect();
                    let mut glosses = Vec::new();
                    for sense in word["sense"].as_array().into_iter().flatten() {
                        let mut grouped = std::collections::BTreeMap::<String, Vec<String>>::new();
                        for gloss in sense["gloss"].as_array().into_iter().flatten() {
                            if let (Some(language), Some(text)) =
                                (gloss["lang"].as_str(), gloss["text"].as_str())
                            {
                                grouped
                                    .entry(language.to_owned())
                                    .or_default()
                                    .push(text.to_owned());
                            }
                        }
                        for (language, definitions) in grouped {
                            glosses.push(DictionaryGloss {
                                language,
                                definitions,
                            });
                        }
                    }
                    DictionaryWord { forms, glosses }
                })
                .collect()
        })
        .map_err(|error| error.to_string())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DictionaryWord {
    forms: Vec<String>,
    glosses: Vec<DictionaryGloss>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DictionaryGloss {
    language: String,
    definitions: Vec<String>,
}

#[tauri::command]
fn lookup_kanji(
    literal: String,
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Option<serde_json::Value>, String> {
    language
        .lookup_kanji(&literal)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn save_dialog(
    raw_text: String,
    corrected_text: String,
    ocr_model: String,
    capture: Option<OcrCaptureInput>,
    app: tauri::AppHandle,
) -> Result<i64, String> {
    if raw_text.chars().count() > 20_000 || corrected_text.chars().count() > 20_000 {
        return Err("O diálogo excede 20 mil caracteres.".into());
    }
    let runtime = app.state::<emulator_runtime::EmulatorRuntime>();
    let storage = app.state::<kotobaboy_storage::AppStorage>();
    let session = app.state::<AppSession>();
    let sha = runtime
        .status()
        .rom
        .ok_or_else(|| "Carregue um jogo antes de salvar a captura.".to_owned())?
        .sha256;
    let capture = capture.map(kotobaboy_storage::OcrCaptureMetadata::from);
    if let Some(metadata) = &capture {
        if metadata.crop_sha256.len() != 64
            || !metadata
                .crop_sha256
                .bytes()
                .all(|byte| byte.is_ascii_hexdigit())
        {
            return Err("Hash do recorte OCR invalido.".into());
        }
        let capture_path = app
            .path()
            .app_data_dir()
            .map_err(|error| error.to_string())?
            .join("captures")
            .join(format!("{}.png", metadata.crop_sha256));
        let file_size = fs::metadata(&capture_path)
            .map_err(|error| format!("Recorte local da captura indisponivel: {error}"))?
            .len();
        if file_size > 8 * 1024 * 1024 {
            return Err("Recorte local excede 8 MiB.".into());
        }
        let bytes = fs::read(capture_path).map_err(|error| error.to_string())?;
        if format!("{:x}", Sha256::digest(&bytes)) != metadata.crop_sha256 {
            return Err("Hash do recorte local nao corresponde ao historico.".into());
        }
    }
    storage
        .save_dialog_in_session(
            &sha,
            &raw_text,
            &corrected_text,
            &ocr_model,
            capture.as_ref(),
            &session.0,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn save_translation(
    dialog_id: i64,
    translation: kotobaboy_translation_runtime::Translation,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .save_translation(
            dialog_id,
            &translation.provider,
            &translation.model,
            &translation.context,
            &translation.provider_version,
            &translation.text,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn list_dialogs(
    game_sha256: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<DialogSummary>, String> {
    let dialogs = storage
        .list_dialogs(&game_sha256)
        .map_err(|error| error.to_string())?;
    dialogs
        .into_iter()
        .map(|dialog| {
            let translations = storage
                .list_translations(dialog.id)
                .map_err(|error| error.to_string())?
                .into_iter()
                .map(|item| TranslationSummary {
                    provider: item.provider,
                    model: item.model,
                    provider_version: item.provider_version,
                    context: item.context,
                    translated_text: item.translated_text,
                    created_at: item.created_at,
                })
                .collect();
            Ok(DialogSummary {
                id: dialog.id,
                game_sha256: dialog.game_sha256,
                raw_text: dialog.raw_text,
                corrected_text: dialog.corrected_text,
                ocr_model: dialog.ocr_model,
                crop_sha256: dialog.crop_sha256,
                roi_x: dialog.roi_x,
                roi_y: dialog.roi_y,
                roi_width: dialog.roi_width,
                roi_height: dialog.roi_height,
                frame_width: dialog.frame_width,
                frame_height: dialog.frame_height,
                preprocessing: dialog.preprocessing,
                ocr_elapsed_ms: dialog.ocr_elapsed_ms,
                captured_at: dialog.captured_at,
                translations,
            })
        })
        .collect()
}

#[tauri::command]
fn correct_dialog(
    id: i64,
    corrected_text: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    if corrected_text.chars().count() > 20_000 {
        return Err("O diálogo excede 20 mil caracteres.".into());
    }
    storage
        .update_dialog_correction(id, &corrected_text)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn remove_dialog(
    id: i64,
    app: tauri::AppHandle,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    let (removed, orphaned_capture) = storage
        .remove_dialog(id)
        .map_err(|error| error.to_string())?;
    if let Some(hash) = orphaned_capture {
        remove_local_capture(&app, &hash)
            .map_err(|error| format!("Dialogo removido; falha ao remover imagem local: {error}"))?;
    }
    Ok(removed)
}

fn remove_local_capture(app: &tauri::AppHandle, hash: &str) -> Result<(), String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("captures");
    remove_local_capture_from(&directory, hash)
}

fn remove_local_capture_from(directory: &Path, hash: &str) -> Result<(), String> {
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

fn prune_unreferenced_captures(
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

fn prune_capture_directory(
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
fn store_capture_png(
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

fn persist_capture_png(directory: &Path, bytes: &[u8]) -> Result<String, String> {
    if bytes.len() < 24 || bytes.len() > 8 * 1024 * 1024 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n")
    {
        return Err("PNG da captura vazio, invalido ou acima de 8 MiB.".into());
    }
    let width = u32::from_be_bytes(bytes[16..20].try_into().expect("PNG width"));
    let height = u32::from_be_bytes(bytes[20..24].try_into().expect("PNG height"));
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
fn save_vocabulary(
    game_sha256: String,
    surface: String,
    lemma: Option<String>,
    reading: Option<String>,
    source_phrase: String,
    source_dialog_id: Option<i64>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_vocabulary(
            &game_sha256,
            &surface,
            lemma.as_deref(),
            reading.as_deref(),
            &source_phrase,
            source_dialog_id,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn list_vocabulary(
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<VocabularySummary>, String> {
    storage
        .list_vocabulary()
        .map(|records| {
            records
                .into_iter()
                .map(|record| VocabularySummary {
                    id: record.id,
                    game_sha256: record.game_sha256,
                    surface: record.surface,
                    lemma: record.lemma,
                    reading: record.reading,
                    source_phrase: record.source_phrase,
                    created_at: record.created_at,
                })
                .collect()
        })
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn remove_vocabulary(
    id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .remove_vocabulary(id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn launch_catalog_game(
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

#[tauri::command]
fn ocr_status(runtime: State<'_, kotobaboy_ocr_runtime::OcrRuntime>) -> bool {
    runtime.is_configured()
}

#[tauri::command]
fn cancel_ocr(runtime: State<'_, kotobaboy_ocr_runtime::OcrRuntime>) {
    runtime.cancel();
}

#[tauri::command]
fn recognize_crop(
    request: tauri::ipc::Request<'_>,
    runtime: State<'_, kotobaboy_ocr_runtime::OcrRuntime>,
) -> Result<kotobaboy_ocr_runtime::OcrResult, String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => runtime
            .recognize_png(bytes)
            .map_err(|error| error.to_string()),
        tauri::ipc::InvokeBody::Json(_) => {
            Err("A captura OCR deve ser enviada como PNG binário.".into())
        }
    }
}

#[tauri::command]
fn pause_emulator(runtime: State<'_, emulator_runtime::EmulatorRuntime>) -> Result<(), String> {
    runtime.pause().map_err(|error| format!("{error:?}"))
}

#[tauri::command]
fn resume_emulator(runtime: State<'_, emulator_runtime::EmulatorRuntime>) -> Result<(), String> {
    runtime.resume().map_err(|error| format!("{error:?}"))
}

#[tauri::command]
fn reset_emulator(runtime: State<'_, emulator_runtime::EmulatorRuntime>) -> Result<(), String> {
    runtime.reset().map_err(|error| format!("{error:?}"))
}

#[tauri::command]
fn save_state(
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
fn load_state(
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
fn flush_sram(
    app: tauri::AppHandle,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    flush_sram_to_disk(&app, &runtime)
}

fn flush_sram_to_disk(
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
fn read_latest_frame(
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
fn read_audio_samples(
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> tauri::ipc::Response {
    let samples = runtime.take_audio_samples();
    tauri::ipc::Response::new(serialize_audio_samples(
        emulator_mgba::MgbaCore::audio_sample_rate_hz(),
        &samples,
    ))
}

fn serialize_audio_samples(sample_rate_hz: u32, samples: &[i16]) -> Vec<u8> {
    let mut payload = Vec::with_capacity(4 + samples.len() * 2);
    payload.extend_from_slice(&sample_rate_hz.to_le_bytes());
    for sample in samples {
        payload.extend_from_slice(&sample.to_le_bytes());
    }
    payload
}

#[tauri::command]
fn set_emulator_keys(
    keys: u32,
    runtime: State<'_, emulator_runtime::EmulatorRuntime>,
) -> Result<(), String> {
    runtime.set_keys(keys).map_err(|error| format!("{error:?}"))
}

fn minimum_header_size(platform: Platform) -> u64 {
    match platform {
        Platform::Gba => 0xC0,
        Platform::Gb | Platform::Gbc => 0x150,
    }
}

fn detect_platform(bytes: &[u8], extension_platform: Platform) -> Result<Platform, String> {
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

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(emulator_runtime::EmulatorRuntime::start())
        .manage(TranslationJobs::default())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let runtime = window
                    .app_handle()
                    .state::<emulator_runtime::EmulatorRuntime>();
                let _ = flush_sram_to_disk(window.app_handle(), &runtime);
                let _ = window.destroy();
            }
        })
        .setup(|app| {
            app.manage(AppSession(new_app_session()));
            let database = app.path().app_data_dir()?.join("kotobaboy.sqlite3");
            let storage = kotobaboy_storage::AppStorage::open(database)
                .map_err(|error| std::io::Error::other(error.to_string()))?;
            if prune_unreferenced_captures(app.handle(), &storage).is_err() {
                eprintln!("Nao foi possivel limpar arquivos de captura OCR sem referencia.");
            }
            app.manage(storage);
            let language_path = app.path().app_data_dir()?.join("language-data.sqlite3");
            app.manage(kotobaboy_storage::LanguageDatabase::open_optional(
                language_path,
            ));
            let crop_cache = app.path().app_cache_dir()?.join("ocr-crops");
            app.manage(kotobaboy_ocr_runtime::OcrRuntime::from_environment(
                crop_cache,
            ));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            health,
            emulator_status,
            select_and_load_rom,
            pause_emulator,
            resume_emulator,
            reset_emulator,
            save_state,
            load_state,
            flush_sram,
            read_latest_frame,
            read_audio_samples,
            set_emulator_keys,
            library_games,
            save_dialog,
            save_translation,
            list_dialogs,
            correct_dialog,
            remove_dialog,
            store_capture_png,
            save_vocabulary,
            list_vocabulary,
            remove_vocabulary,
            analyze_japanese,
            language_data_release,
            lookup_japanese_word,
            lookup_kanji,
            local_ollama_models,
            translate_locally,
            cancel_translation,
            remove_library_game,
            launch_catalog_game,
            ocr_status,
            cancel_ocr,
            recognize_crop
        ])
        .run(tauri::generate_context!())
        .expect("failed to run KotobaBoy desktop application");
}

#[cfg(test)]
mod tests {
    use super::{
        detect_platform, minimum_header_size, persist_capture_png, prune_capture_directory,
        remove_local_capture_from, serialize_audio_samples,
    };
    use emulator_contracts::Platform;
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
    fn audio_packet_transmits_sample_rate_and_little_endian_stereo_pcm() {
        let packet = serialize_audio_samples(96_000, &[123, -456]);
        assert_eq!(&packet[..4], &96_000_u32.to_le_bytes());
        assert_eq!(
            &packet[4..],
            &[123_i16.to_le_bytes(), (-456_i16).to_le_bytes()].concat()
        );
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
