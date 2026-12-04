use tauri::State;

#[tauri::command]
pub(crate) fn list_learner_profiles(
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::LearnerProfile>, String> {
    storage
        .list_learner_profiles()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_reading_capture(
    capture: kotobaboy_storage::ReadingCaptureInput,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_reading_capture(&capture)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_reading_captures(
    profile_id: String,
    limit: usize,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::ReadingCapture>, String> {
    storage
        .list_reading_captures(&profile_id, limit)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn delete_reading_capture(
    profile_id: String,
    capture_id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .delete_reading_capture(&profile_id, capture_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_reading_position(
    position: kotobaboy_storage::ReadingPositionInput,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .save_reading_position(&position)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn get_reading_position(
    profile_id: String,
    edition_hash: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Option<kotobaboy_storage::ReadingPosition>, String> {
    storage
        .get_reading_position(&profile_id, &edition_hash)
        .map_err(|error| error.to_string())
}
