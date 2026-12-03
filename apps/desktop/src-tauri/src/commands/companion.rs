use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[derive(Debug, Clone, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SecondaryWindowState {
    schema_version: u8,
    session_id: String,
    capture_id: String,
    revision: u64,
    rom_sha256: Option<String>,
    text: Option<String>,
    updated_at: u64,
}

#[derive(Default)]
pub(crate) struct CompanionSharedState(Mutex<Option<SecondaryWindowState>>);

fn validate_state(payload: &SecondaryWindowState) -> Result<(), &'static str> {
    if payload.schema_version != 1
        || payload.session_id.is_empty()
        || payload.session_id.len() > 128
        || payload.capture_id.is_empty()
        || payload.capture_id.len() > 128
        || payload.revision == 0
        || payload.updated_at == 0
        || payload.rom_sha256.as_deref().is_some_and(|hash| {
            hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit())
        })
        || payload
            .text
            .as_deref()
            .is_some_and(|text| text.chars().count() > 20_000)
    {
        return Err("Estado da segunda tela inválido ou acima dos limites.");
    }
    Ok(())
}

fn is_newer_revision(
    current: Option<&SecondaryWindowState>,
    candidate: &SecondaryWindowState,
) -> bool {
    current.is_none_or(|previous| candidate.revision > previous.revision)
}

#[tauri::command]
pub(crate) async fn open_companion_window(
    window: WebviewWindow,
    app: AppHandle,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Somente a janela principal pode abrir a segunda tela.".into());
    }
    if let Some(companion) = app.get_webview_window("companion") {
        companion.show().map_err(|error| error.to_string())?;
        companion.set_focus().map_err(|error| error.to_string())?;
        return Ok(());
    }
    WebviewWindowBuilder::new(&app, "companion", WebviewUrl::App("index.html".into()))
        .title("KotobaBoy · Segunda tela")
        .inner_size(520.0, 720.0)
        .min_inner_size(360.0, 480.0)
        .resizable(true)
        .build()
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn publish_companion_state(
    window: WebviewWindow,
    app: AppHandle,
    shared: State<'_, CompanionSharedState>,
    payload: SecondaryWindowState,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Somente a janela principal pode publicar o estado da sessão.".into());
    }
    validate_state(&payload).map_err(str::to_owned)?;
    {
        let mut current = shared
            .0
            .lock()
            .map_err(|_| "Estado da segunda tela indisponível.".to_owned())?;
        if !is_newer_revision(current.as_ref(), &payload) {
            return Ok(());
        }
        *current = Some(payload.clone());
    }
    if app.get_webview_window("companion").is_some() {
        app.emit_to("companion", "companion-state", payload)
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn get_companion_state(
    window: WebviewWindow,
    shared: State<'_, CompanionSharedState>,
) -> Result<Option<SecondaryWindowState>, String> {
    if window.label() != "companion" {
        return Err("O estado compartilhado só pode ser lido pela segunda tela.".into());
    }
    shared
        .0
        .lock()
        .map(|state| state.clone())
        .map_err(|_| "Estado da segunda tela indisponível.".to_owned())
}

#[cfg(test)]
mod tests {
    use super::{SecondaryWindowState, is_newer_revision, validate_state};

    fn state() -> SecondaryWindowState {
        SecondaryWindowState {
            schema_version: 1,
            session_id: "session-1".into(),
            capture_id: "capture-1".into(),
            revision: 1,
            rom_sha256: Some("a".repeat(64)),
            text: Some("こんにちは".into()),
            updated_at: 1,
        }
    }

    #[test]
    fn accepts_bounded_session_and_capture_state() {
        assert!(validate_state(&state()).is_ok());
    }

    #[test]
    fn rejects_invalid_hash_and_oversized_text() {
        let mut invalid_hash = state();
        invalid_hash.rom_sha256 = Some("../rom".into());
        assert!(validate_state(&invalid_hash).is_err());

        let mut oversized_text = state();
        oversized_text.text = Some("日".repeat(20_001));
        assert!(validate_state(&oversized_text).is_err());
    }

    #[test]
    fn rejects_stale_and_duplicate_revisions() {
        let current = state();
        assert!(!is_newer_revision(Some(&current), &current));
        let mut newer = current.clone();
        newer.revision += 1;
        assert!(is_newer_revision(Some(&current), &newer));
    }
}
