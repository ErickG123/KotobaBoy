use tauri::{Manager, State};

use super::AppSession;

#[tauri::command]
pub(crate) fn list_adventure_timeline(
    query: kotobaboy_storage::AdventureTimelineQuery,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::AdventureEvent>, String> {
    storage
        .list_adventure_timeline(&query)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_adventure_sessions(
    game_sha256: Option<String>,
    limit: usize,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::AdventureSessionSummary>, String> {
    storage
        .list_adventure_sessions(game_sha256.as_deref(), limit)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn record_emulator_timeline_event(
    event_id: String,
    event_type: String,
    game_sha256: String,
    title: String,
    detail: String,
    app: tauri::AppHandle,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    let event = kotobaboy_storage::EmulatorTimelineEventInput {
        event_id,
        event_type,
        game_sha256,
        session_id: app.state::<AppSession>().current_session_id()?,
        title,
        detail,
    };
    storage
        .record_emulator_timeline_event(&event)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_personal_note(
    note: kotobaboy_storage::PersonalNoteInput,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_personal_note(&note)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn remove_personal_note(
    profile_id: String,
    id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .remove_personal_note(&profile_id, id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_context_bookmark(
    bookmark: kotobaboy_storage::ContextBookmarkInput,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_context_bookmark(&bookmark)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn remove_context_bookmark(
    profile_id: String,
    id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .remove_context_bookmark(&profile_id, id)
        .map_err(|error| error.to_string())
}
