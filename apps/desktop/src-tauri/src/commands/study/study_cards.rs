use tauri::State;

#[tauri::command]
pub(crate) fn save_study_card(
    card: kotobaboy_storage::StudyCardInput,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_study_card(&card)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn import_study_cards(
    cards: Vec<kotobaboy_storage::StudyCardInput>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<usize, String> {
    storage
        .import_study_cards(&cards)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn merge_mobile_study_backup(
    profile_id: String,
    cards: Vec<kotobaboy_storage::MobileBackupCardInput>,
    events: Vec<kotobaboy_storage::MobileBackupReviewEventInput>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<kotobaboy_storage::MobileStudyMergeResult, String> {
    storage
        .merge_mobile_study_backup(&profile_id, &cards, &events)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_due_study_cards(
    profile_id: String,
    now: i64,
    limit: usize,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::StudyCard>, String> {
    storage
        .list_due_study_cards(&profile_id, now, limit)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_study_cards(
    profile_id: String,
    limit: usize,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::StudyCard>, String> {
    storage
        .list_study_cards(&profile_id, limit)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn set_study_card_suspended(
    profile_id: String,
    card_id: i64,
    suspended: bool,
    changed_at: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .set_study_card_suspended(&profile_id, card_id, suspended, changed_at)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn set_study_card_archived(
    profile_id: String,
    card_id: i64,
    archived: bool,
    changed_at: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .set_study_card_archived(&profile_id, card_id, archived, changed_at)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_corrected_study_sources(
    limit: usize,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::StudyCorrectedSource>, String> {
    storage
        .list_corrected_study_sources(limit)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn record_study_attempt(
    attempt: kotobaboy_storage::StudyAttemptInput,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .record_study_attempt(&attempt)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_kanji_handwriting_attempt(
    attempt: kotobaboy_storage::KanjiHandwritingAttemptInput,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_kanji_handwriting_attempt(&attempt)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_kanji_handwriting_attempts(
    profile_id: String,
    literal: String,
    limit: usize,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::KanjiHandwritingAttempt>, String> {
    storage
        .list_kanji_handwriting_attempts(&profile_id, &literal, limit)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn delete_kanji_handwriting_attempt(
    profile_id: String,
    attempt_id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .delete_kanji_handwriting_attempt(&profile_id, attempt_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_study_attempts(
    profile_id: String,
    limit: usize,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::StudyAttempt>, String> {
    storage
        .list_study_attempts(&profile_id, limit)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn review_study_card(
    profile_id: String,
    card_id: i64,
    grade: u8,
    reviewed_at: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<kotobaboy_storage::StudySchedule, String> {
    storage
        .review_study_card(&profile_id, card_id, grade, reviewed_at)
        .map_err(|error| error.to_string())
}
