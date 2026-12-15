use tauri::State;

use super::AppSession;

#[tauri::command]
pub(crate) fn list_glossary(
    game_sha256: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::GlossaryEntry>, String> {
    storage
        .list_glossary(game_sha256.as_deref())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_glossary_entry(
    entry: kotobaboy_storage::GlossaryEntry,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .upsert_glossary_entry(&entry)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn remove_glossary_entry(
    id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<bool, String> {
    storage
        .remove_glossary_entry(id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn import_glossary_entries(
    entries: Vec<kotobaboy_storage::GlossaryEntry>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<usize, String> {
    storage
        .import_glossary_entries(&entries)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_knowledge_entities(
    game_sha256: String,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::KnowledgeEntity>, String> {
    storage
        .list_knowledge_entities_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &game_sha256,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_knowledge_assertions(
    game_sha256: String,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::KnowledgeAssertion>, String> {
    storage
        .list_knowledge_assertions_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &game_sha256,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_speaker_profiles(
    game_sha256: String,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::SpeakerProfile>, String> {
    storage
        .list_speaker_profiles_for_profile(profile_id.as_deref().unwrap_or("default"), &game_sha256)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_speaker_profile(
    game_sha256: String,
    draft: kotobaboy_storage::SpeakerProfileDraft,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_speaker_profile_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &game_sha256,
            &draft,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_dialog_speaker_assignments(
    game_sha256: String,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::DialogSpeakerAssignment>, String> {
    storage
        .list_dialog_speaker_assignments_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &game_sha256,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn assign_dialog_speaker(
    game_sha256: String,
    dialog_id: i64,
    speaker_profile_id: Option<i64>,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .assign_dialog_speaker_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &game_sha256,
            dialog_id,
            speaker_profile_id,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_knowledge_assertion_revisions(
    game_sha256: String,
    assertion_id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::KnowledgeAssertionRevision>, String> {
    storage
        .list_knowledge_assertion_revisions(&game_sha256, assertion_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_knowledge_entity(
    game_sha256: String,
    entity_type: String,
    canonical_name: String,
    aliases: Vec<String>,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_knowledge_entity_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &game_sha256,
            &entity_type,
            &canonical_name,
            &aliases,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub(crate) fn save_knowledge_assertion(
    entity_id: i64,
    game_sha256: String,
    dialog_id: i64,
    statement: String,
    origin: String,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
    session: State<'_, AppSession>,
) -> Result<i64, String> {
    storage
        .save_knowledge_assertion_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &session.current_branch_id()?,
            entity_id,
            &game_sha256,
            &session.current_session_id()?,
            dialog_id,
            &statement,
            &origin,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn revise_knowledge_assertion(
    game_sha256: String,
    assertion_id: i64,
    statement: String,
    origin: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .revise_knowledge_assertion(&game_sha256, assertion_id, &statement, &origin)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn archive_knowledge_assertion(
    game_sha256: String,
    assertion_id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .archive_knowledge_assertion(&game_sha256, assertion_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn restore_knowledge_assertion_revision(
    game_sha256: String,
    assertion_id: i64,
    revision_id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .restore_knowledge_assertion_revision(&game_sha256, assertion_id, revision_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub(crate) fn retrieve_story_context(
    game_sha256: String,
    cursor_dialog_id: i64,
    query: String,
    include_all_sessions: Option<bool>,
    profile_id: Option<String>,
    current_branch_only: Option<bool>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
    session: State<'_, AppSession>,
) -> Result<kotobaboy_storage::ContextBundle, String> {
    let branch_id = if current_branch_only.unwrap_or(false) {
        Some(session.current_branch_id()?)
    } else {
        None
    };
    storage
        .context_bundle_with_profile_and_branch(
            profile_id.as_deref().unwrap_or("default"),
            branch_id.as_deref(),
            &game_sha256,
            &session.current_session_id()?,
            cursor_dialog_id,
            &query,
            4_000,
            include_all_sessions.unwrap_or(false),
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn merge_knowledge_entities(
    game_sha256: String,
    source_entity_id: i64,
    target_entity_id: i64,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .merge_knowledge_entities(&game_sha256, source_entity_id, target_entity_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn split_knowledge_entity(
    game_sha256: String,
    source_entity_id: i64,
    new_entity_type: String,
    new_canonical_name: String,
    new_aliases: Vec<String>,
    assertion_ids: Vec<i64>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .split_knowledge_entity(
            &game_sha256,
            source_entity_id,
            &new_entity_type,
            &new_canonical_name,
            &new_aliases,
            &assertion_ids,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_knowledge_assertion_conflicts(
    game_sha256: String,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::KnowledgeAssertionConflict>, String> {
    storage
        .list_knowledge_assertion_conflicts_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &game_sha256,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn flag_knowledge_assertion_conflict(
    game_sha256: String,
    assertion_a_id: i64,
    assertion_b_id: i64,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .flag_knowledge_assertion_conflict_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &game_sha256,
            assertion_a_id,
            assertion_b_id,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn resolve_knowledge_assertion_conflict(
    game_sha256: String,
    conflict_id: i64,
    winning_assertion_id: Option<i64>,
    archive_loser: bool,
    resolution_note: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .resolve_knowledge_assertion_conflict(
            &game_sha256,
            conflict_id,
            winning_assertion_id,
            archive_loser,
            &resolution_note,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_dialog_speaker_assignment_history(
    game_sha256: String,
    dialog_id: Option<i64>,
    profile_id: Option<String>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::DialogSpeakerAssignmentHistory>, String> {
    storage
        .list_dialog_speaker_assignment_history_for_profile(
            profile_id.as_deref().unwrap_or("default"),
            &game_sha256,
            dialog_id,
        )
        .map_err(|error| error.to_string())
}
