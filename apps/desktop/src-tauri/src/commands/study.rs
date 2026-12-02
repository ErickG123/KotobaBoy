use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet},
    fs,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
};
use tauri::{Manager, State};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DialogSummary {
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
pub(crate) struct OcrCaptureInput {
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
pub(crate) struct TranslationSummary {
    provider: String,
    model: String,
    provider_version: String,
    context: String,
    translated_text: String,
    created_at: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TokenSummary {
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
pub(crate) struct GrammarHintSummary {
    rule_id: String,
    description_pt_br: String,
    ruleset_version: String,
}

#[tauri::command]
pub(crate) fn local_ollama_models() -> Result<Vec<String>, String> {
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
pub(crate) struct TranslationJobs(Mutex<TranslationJobRegistry>);

#[derive(Default)]
struct TranslationJobRegistry {
    active: HashMap<String, Arc<AtomicBool>>,
    cancelled_before_start: HashSet<String>,
}

pub(crate) struct AppSession(pub(crate) String);

pub(crate) fn new_app_session() -> String {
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
pub(crate) fn translate_locally(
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
pub(crate) fn cancel_translation(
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
pub(crate) fn analyze_japanese(text: String) -> Result<Vec<TokenSummary>, String> {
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
pub(crate) fn language_data_release(
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Option<String>, String> {
    language.release().map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn lookup_japanese_word(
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
pub(crate) struct DictionaryWord {
    forms: Vec<String>,
    glosses: Vec<DictionaryGloss>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DictionaryGloss {
    language: String,
    definitions: Vec<String>,
}

#[tauri::command]
pub(crate) fn lookup_kanji(
    literal: String,
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Option<serde_json::Value>, String> {
    language
        .lookup_kanji(&literal)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_dialog(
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
pub(crate) fn save_translation(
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
pub(crate) fn list_dialogs(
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
pub(crate) fn correct_dialog(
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
pub(crate) fn remove_dialog(
    id: i64,
    app: tauri::AppHandle,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    let (removed, orphaned_capture) = storage
        .remove_dialog(id)
        .map_err(|error| error.to_string())?;
    if let Some(hash) = orphaned_capture {
        super::ocr::remove_local_capture(&app, &hash)
            .map_err(|error| format!("Dialogo removido; falha ao remover imagem local: {error}"))?;
    }
    Ok(removed)
}
