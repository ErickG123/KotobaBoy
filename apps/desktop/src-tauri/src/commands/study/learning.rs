use tauri::State;

#[tauri::command]
pub(crate) fn create_learner_profile(
    profile: kotobaboy_storage::LearnerProfile,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .create_learner_profile(&profile)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn delete_learner_profile(
    profile_id: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .delete_learner_profile(&profile_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn record_learning_evidence(
    evidence: kotobaboy_storage::LearningEvidence,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .record_learning_evidence(&evidence)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn learning_estimates(
    profile_id: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::KnowledgeEstimate>, String> {
    storage
        .learning_estimates(&profile_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_learning_evidence(
    profile_id: String,
    limit: Option<usize>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::LearningEvidenceRecord>, String> {
    storage
        .list_learning_evidence(&profile_id, limit.unwrap_or(200))
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn set_learning_evidence_excluded(
    profile_id: String,
    event_id: String,
    excluded: bool,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .set_learning_evidence_excluded(&profile_id, &event_id, excluded)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn export_knowledge_profile(
    profile_id: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<kotobaboy_storage::KnowledgeProfileArchive, String> {
    storage
        .export_knowledge_profile(&profile_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn import_knowledge_profile(
    archive: kotobaboy_storage::KnowledgeProfileArchive,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<usize, String> {
    storage
        .import_knowledge_profile(&archive)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn learning_profile_settings(
    profile_id: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<kotobaboy_storage::LearningProfileSettings, String> {
    storage
        .learning_profile_settings(&profile_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn set_learning_profile_settings(
    profile_id: String,
    settings: kotobaboy_storage::LearningProfileSettings,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .set_learning_profile_settings(&profile_id, &settings)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn daily_learning_analytics(
    profile_id: String,
    days: u16,
    game_sha256: Option<String>,
    now: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::DailyLearningAggregate>, String> {
    storage
        .daily_learning_analytics(&profile_id, days, game_sha256.as_deref(), now)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn daily_learning_analytics_for_windows(
    profile_id: String,
    game_sha256: Option<String>,
    windows: Vec<kotobaboy_storage::LearningDayWindow>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::LocalDailyLearningAggregate>, String> {
    storage
        .daily_learning_analytics_for_windows(&profile_id, game_sha256.as_deref(), &windows)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn daily_review_goal(
    profile_id: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Option<kotobaboy_storage::DailyReviewGoal>, String> {
    storage
        .daily_review_goal(&profile_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn set_daily_review_goal(
    profile_id: String,
    target: u32,
    updated_at: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<kotobaboy_storage::DailyReviewGoal, String> {
    storage
        .set_daily_review_goal(&profile_id, target, updated_at)
        .map_err(|error| error.to_string())
}
