use std::fs;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{Manager, State};

use super::AppSession;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DialogSummary {
    id: i64,
    game_sha256: String,
    session_id: String,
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
    frame_sequence: Option<u64>,
    preprocessing: Option<String>,
    ocr_elapsed_ms: Option<u64>,
    captured_at: i64,
    translations: Vec<TranslationSummary>,
    translation_revisions: Vec<TranslationRevisionSummary>,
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
    frame_sequence: Option<u64>,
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
            frame_sequence: input.frame_sequence,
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
pub(crate) struct TranslationRevisionSummary {
    id: i64,
    source_text: String,
    context: String,
    natural_text: String,
    literal_text: Option<String>,
    explanation_text: Option<String>,
    restored_from_id: Option<i64>,
    reviewed_at: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SaveTranslationRevisionInput {
    context: String,
    natural_text: String,
    literal_text: Option<String>,
    explanation_text: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CompanionDialogSummary {
    id: i64,
    raw_text: String,
    corrected_text: Option<String>,
    captured_at: i64,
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
            &session.current_session_id()?,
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
pub(crate) fn save_translation_revision(
    dialog_id: i64,
    revision: SaveTranslationRevisionInput,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .save_translation_revision(
            dialog_id,
            &revision.context,
            &revision.natural_text,
            revision.literal_text.as_deref(),
            revision.explanation_text.as_deref(),
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn restore_translation_revision(
    dialog_id: i64,
    revision_id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .restore_translation_revision(dialog_id, revision_id)
        .map(|_| ())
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
            let translation_revisions = storage
                .list_translation_revisions(dialog.id)
                .map_err(|error| error.to_string())?
                .into_iter()
                .map(|item| TranslationRevisionSummary {
                    id: item.id,
                    source_text: item.source_text,
                    context: item.context,
                    natural_text: item.natural_text,
                    literal_text: item.literal_text,
                    explanation_text: item.explanation_text,
                    restored_from_id: item.restored_from_id,
                    reviewed_at: item.reviewed_at,
                })
                .collect();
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
                session_id: dialog.session_id,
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
                frame_sequence: dialog.frame_sequence,
                preprocessing: dialog.preprocessing,
                ocr_elapsed_ms: dialog.ocr_elapsed_ms,
                captured_at: dialog.captured_at,
                translations,
                translation_revisions,
            })
        })
        .collect()
}

#[tauri::command]
pub(crate) fn list_companion_dialogs(
    game_sha256: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<CompanionDialogSummary>, String> {
    storage
        .list_recent_dialogs(&game_sha256, 100)
        .map(|dialogs| {
            dialogs
                .into_iter()
                .map(|dialog| CompanionDialogSummary {
                    id: dialog.id,
                    raw_text: dialog.raw_text,
                    corrected_text: dialog.corrected_text,
                    captured_at: dialog.captured_at,
                })
                .collect()
        })
        .map_err(|error| error.to_string())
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
        crate::commands::ocr::remove_local_capture(&app, &hash)
            .map_err(|error| format!("Dialogo removido; falha ao remover imagem local: {error}"))?;
    }
    Ok(removed)
}
