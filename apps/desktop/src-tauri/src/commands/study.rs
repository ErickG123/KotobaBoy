use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet},
    fs,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU64, Ordering},
    },
};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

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
pub(crate) struct GameCorpusAnalysis {
    game_sha256: String,
    total_dialog_count: u64,
    sampled_dialog_count: usize,
    corrected_dialog_count: usize,
    raw_dialog_count: usize,
    text_character_count: usize,
    period_start: Option<i64>,
    period_end: Option<i64>,
    sample_limit: usize,
    text_limit: usize,
    sample_truncated: bool,
    dictionary_version: String,
    grammar_ruleset_version: String,
    tokens: Vec<TokenSummary>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CompanionDialogSummary {
    id: i64,
    raw_text: String,
    corrected_text: Option<String>,
    captured_at: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct GrammarHintSummary {
    rule_id: String,
    description_pt_br: String,
    ruleset_version: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct GrammarAnalysisSummary {
    ruleset_version: &'static str,
    tokens: Vec<TokenSummary>,
    matches: Vec<GrammarMatchSummary>,
    patterns: Vec<GrammarPatternSummary>,
    comparisons: Vec<PatternComparisonSummary>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct PatternComparisonSummary {
    id: &'static str,
    title: &'static str,
    pattern_ids: &'static [&'static str],
    summary_pt_br: &'static str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GrammarMatchSummary {
    pattern_id: &'static str,
    span: GrammarSpanSummary,
    original: String,
    expansion_proposal: Option<&'static str>,
    alternatives_pt_br: &'static [&'static str],
    certainty: &'static str,
    ruleset_version: &'static str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GrammarSpanSummary {
    start_byte: usize,
    end_byte: usize,
    start_utf16: usize,
    end_utf16: usize,
    token_start: usize,
    token_end: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GrammarPatternSummary {
    id: &'static str,
    title: &'static str,
    form: &'static str,
    explanation_pt_br: &'static str,
    conditions_pt_br: &'static str,
    register: &'static str,
    reference_url: &'static str,
    jlpt_estimate: Option<&'static str>,
    examples: Vec<GrammarExampleSummary>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct GrammarExampleSummary {
    japanese: &'static str,
    note_pt_br: &'static str,
}

#[tauri::command]
pub(crate) async fn local_ollama_models() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        use kotobaboy_translation_runtime::{
            OllamaLocalProvider, TranslationProvider, TranslationStatus,
        };
        let provider = OllamaLocalProvider;
        match provider.status()? {
            TranslationStatus::Ready => provider.list_models(),
            TranslationStatus::Unavailable | TranslationStatus::Disabled => Ok(Vec::new()),
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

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
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::KnowledgeEntity>, String> {
    storage
        .list_knowledge_entities(&game_sha256)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_knowledge_assertions(
    game_sha256: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::KnowledgeAssertion>, String> {
    storage
        .list_knowledge_assertions(&game_sha256)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_speaker_profiles(
    game_sha256: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::SpeakerProfile>, String> {
    storage
        .list_speaker_profiles(&game_sha256)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_speaker_profile(
    game_sha256: String,
    draft: kotobaboy_storage::SpeakerProfileDraft,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_speaker_profile(&game_sha256, &draft)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn list_dialog_speaker_assignments(
    game_sha256: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<Vec<kotobaboy_storage::DialogSpeakerAssignment>, String> {
    storage
        .list_dialog_speaker_assignments(&game_sha256)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn assign_dialog_speaker(
    game_sha256: String,
    dialog_id: i64,
    speaker_profile_id: Option<i64>,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<(), String> {
    storage
        .assign_dialog_speaker(&game_sha256, dialog_id, speaker_profile_id)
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
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<i64, String> {
    storage
        .save_knowledge_entity(&game_sha256, &entity_type, &canonical_name, &aliases)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn save_knowledge_assertion(
    entity_id: i64,
    game_sha256: String,
    dialog_id: i64,
    statement: String,
    origin: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
    session: State<'_, AppSession>,
) -> Result<i64, String> {
    storage
        .save_knowledge_assertion(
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
pub(crate) fn retrieve_story_context(
    game_sha256: String,
    cursor_dialog_id: i64,
    query: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
    session: State<'_, AppSession>,
) -> Result<kotobaboy_storage::ContextBundle, String> {
    storage
        .context_bundle(
            &game_sha256,
            &session.current_session_id()?,
            cursor_dialog_id,
            &query,
            4_000,
        )
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn current_app_session(session: State<'_, AppSession>) -> Result<String, String> {
    session.current_session_id()
}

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

#[derive(Clone, Default)]
pub(crate) struct TranslationJobs(Arc<Mutex<TranslationJobRegistry>>);

#[derive(Default)]
struct TranslationJobRegistry {
    active: HashMap<String, Arc<AtomicBool>>,
    cancelled_before_start: HashSet<String>,
}

pub(crate) struct AppSession {
    pub(crate) id: String,
    next_game_session: AtomicU64,
    active_game_session: Mutex<Option<String>>,
}

impl AppSession {
    pub(crate) fn current_session_id(&self) -> Result<String, String> {
        self.active_game_session
            .lock()
            .map_err(|_| "estado da sessão indisponível".to_owned())
            .map(|active| active.clone().unwrap_or_else(|| self.id.clone()))
    }

    pub(crate) fn start_game_session(
        &self,
        storage: &kotobaboy_storage::AppStorage,
        game_sha256: &str,
    ) -> Result<(), String> {
        let mut active = self
            .active_game_session
            .lock()
            .map_err(|_| "estado da sessão indisponível".to_owned())?;
        let session_id = format!(
            "{}-game-{}",
            self.id,
            self.next_game_session.fetch_add(1, Ordering::Relaxed)
        );
        storage
            .rotate_adventure_session(active.as_deref(), &session_id, game_sha256)
            .map_err(|error| error.to_string())?;
        *active = Some(session_id);
        Ok(())
    }

    pub(crate) fn end_game_session(
        &self,
        storage: &kotobaboy_storage::AppStorage,
        reason: &str,
    ) -> Result<(), String> {
        let mut active = self
            .active_game_session
            .lock()
            .map_err(|_| "estado da sessão indisponível".to_owned())?;
        if let Some(session_id) = active.as_deref() {
            storage
                .end_adventure_session(session_id, reason)
                .map_err(|error| error.to_string())?;
        }
        *active = None;
        Ok(())
    }
}

pub(crate) fn new_app_session() -> AppSession {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    AppSession {
        id: format!("{:x}-{:x}", std::process::id(), nanos),
        next_game_session: AtomicU64::new(0),
        active_game_session: Mutex::new(None),
    }
}

fn valid_translation_request_id(request_id: &str) -> bool {
    !request_id.is_empty()
        && request_id.len() <= 128
        && request_id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || character == '-')
}

fn request_translation_cancellation(
    registry: &mut TranslationJobRegistry,
    request_id: String,
) -> bool {
    if let Some(cancellation) = registry.active.get(&request_id) {
        cancellation.store(true, Ordering::Release);
        true
    } else if registry.cancelled_before_start.len() < 64 {
        registry.cancelled_before_start.insert(request_id);
        true
    } else {
        false
    }
}

#[tauri::command]
pub(crate) async fn translate_locally(
    text: String,
    model: String,
    request_id: String,
    include_context: bool,
    include_glossary: Option<bool>,
    include_story_context: Option<bool>,
    app: tauri::AppHandle,
) -> Result<kotobaboy_translation_runtime::Translation, String> {
    if !valid_translation_request_id(&request_id) {
        return Err("Identificador de tradução inválido.".into());
    }
    let jobs = app.state::<TranslationJobs>().inner().clone();
    let runtime = app
        .state::<emulator_runtime::EmulatorRuntime>()
        .inner()
        .clone();
    let storage = app.state::<kotobaboy_storage::AppStorage>().inner().clone();
    let session = app.state::<AppSession>().current_session_id()?;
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
    let request_id_for_cleanup = request_id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        (|| {
            let mut context = if include_context {
                let game_sha256 = runtime
                    .status()
                    .rom
                    .ok_or_else(|| "Carregue um jogo para usar contexto da sessão.".to_owned())?
                    .sha256;
                storage
                    .recent_translation_context(&game_sha256, &session)
                    .map_err(|error| error.to_string())?
            } else {
                String::new()
            };
            if include_story_context.unwrap_or(false) {
                let game_sha256 = runtime
                    .status()
                    .rom
                    .ok_or_else(|| "Load a game to use its story context.".to_owned())?
                    .sha256;
                if let Some(cursor) = storage
                    .latest_session_dialog_id(&game_sha256, &session)
                    .map_err(|error| error.to_string())?
                {
                    let bundle = storage
                        .context_bundle(&game_sha256, &session, cursor, "", 500)
                        .map_err(|error| error.to_string())?;
                    if !bundle.text.is_empty() {
                        let separator = usize::from(!context.is_empty());
                        let recent_budget =
                            1_000usize.saturating_sub(bundle.text.chars().count() + separator);
                        let recent: String = context
                            .chars()
                            .rev()
                            .take(recent_budget)
                            .collect::<Vec<_>>()
                            .into_iter()
                            .rev()
                            .collect();
                        context = if recent.is_empty() {
                            bundle.text
                        } else {
                            format!("{recent}\n{}", bundle.text)
                        };
                    }
                }
            }
            let glossary_terms = if include_glossary.unwrap_or(false) {
                let game_sha256 = runtime
                    .status()
                    .rom
                    .ok_or_else(|| "Load a game to use its glossary.".to_owned())?
                    .sha256;
                storage
                    .matching_glossary(Some(&game_sha256), &text, 32)
                    .map_err(|error| error.to_string())?
                    .into_iter()
                    .map(|entry| kotobaboy_translation_runtime::GlossaryTerm {
                        source_term: entry.source_term,
                        preferred_translation: entry.preferred_translation,
                    })
                    .collect::<Vec<_>>()
            } else {
                Vec::new()
            };
            let cache_context =
                kotobaboy_translation_runtime::translation_context_key(&context, &glossary_terms)?;
            if cancellation.load(Ordering::Acquire) {
                return Err("Tradução cancelada.".into());
            }
            if let Some(game) = runtime.status().rom
                && let Some(reviewed) = storage
                    .reviewed_translation(&game.sha256, &text, &cache_context)
                    .map_err(|error| error.to_string())?
            {
                return Ok(kotobaboy_translation_runtime::Translation {
                    uncertain: false,
                    text: reviewed,
                    model: "revisão humana".into(),
                    provider: "Memória revisada local".into(),
                    provider_version: "human-review-v1".into(),
                    context: cache_context,
                });
            }
            let provider_name = "Ollama local (127.0.0.1)";
            let provider_version = kotobaboy_translation_runtime::OLLAMA_PROVIDER_VERSION;
            if let Some(cached_text) = storage
                .cached_translation(
                    &text,
                    &cache_context,
                    provider_name,
                    &model,
                    provider_version,
                )
                .map_err(|error| error.to_string())?
            {
                return Ok(kotobaboy_translation_runtime::Translation {
                    uncertain: cached_text.contains("[incerto]"),
                    text: cached_text,
                    model: model.clone(),
                    provider: provider_name.into(),
                    provider_version: provider_version.into(),
                    context: cache_context,
                });
            }
            kotobaboy_translation_runtime::translate_with_glossary(
                &text,
                &model,
                &context,
                &glossary_terms,
                &cancellation,
            )
        })()
    })
    .await;
    if let Ok(mut registry) = jobs.0.lock() {
        registry.active.remove(&request_id_for_cleanup);
        registry
            .cancelled_before_start
            .remove(&request_id_for_cleanup);
    }
    result.map_err(|error| error.to_string())?
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct CompanionChatChunkPayload {
    request_id: String,
    text: String,
}

#[tauri::command]
pub(crate) async fn companion_chat_locally(
    window: WebviewWindow,
    app: AppHandle,
    request_id: String,
    model: String,
    turns: Vec<kotobaboy_translation_runtime::ConversationTurn>,
) -> Result<kotobaboy_translation_runtime::LocalChatResult, String> {
    if window.label() != "main" {
        return Err("A conversa local só pode ser iniciada pela janela principal.".into());
    }
    if !valid_translation_request_id(&request_id) {
        return Err("Identificador da conversa local inválido.".into());
    }
    let jobs = app.state::<TranslationJobs>().inner().clone();
    let cancellation = Arc::new(AtomicBool::new(false));
    {
        let mut registry = jobs
            .0
            .lock()
            .map_err(|_| "Estado de conversa local indisponível.".to_owned())?;
        if registry.active.contains_key(&request_id) {
            return Err("Já existe uma tarefa com este identificador.".into());
        }
        if registry.cancelled_before_start.remove(&request_id) {
            cancellation.store(true, Ordering::Release);
        }
        registry
            .active
            .insert(request_id.clone(), Arc::clone(&cancellation));
    }
    let request_id_for_cleanup = request_id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        kotobaboy_translation_runtime::chat_with_ollama(
            &model,
            &turns,
            &cancellation,
            &mut |text| {
                app.emit_to(
                    "main",
                    "companion-chat-chunk",
                    CompanionChatChunkPayload {
                        request_id: request_id.clone(),
                        text: text.to_owned(),
                    },
                )
                .map_err(|_| "Não foi possível atualizar o fluxo da conversa local.".to_owned())
            },
        )
    })
    .await
    .map_err(|error| error.to_string());
    if let Ok(mut registry) = jobs.0.lock() {
        registry.active.remove(&request_id_for_cleanup);
        registry
            .cancelled_before_start
            .remove(&request_id_for_cleanup);
    }
    result?
}

#[tauri::command]
pub(crate) fn cancel_companion_chat(
    request_id: String,
    jobs: State<'_, TranslationJobs>,
) -> Result<bool, String> {
    if !valid_translation_request_id(&request_id) {
        return Err("Identificador da conversa local inválido.".into());
    }
    let mut registry = jobs
        .0
        .lock()
        .map_err(|_| "Estado de conversa local indisponível.".to_owned())?;
    Ok(request_translation_cancellation(&mut registry, request_id))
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
    Ok(request_translation_cancellation(&mut registry, request_id))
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
pub(crate) async fn analyze_game_corpus(
    game_sha256: String,
    storage: State<'_, kotobaboy_storage::AppStorage>,
) -> Result<GameCorpusAnalysis, String> {
    if game_sha256.len() != 64 || !game_sha256.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("Hash do jogo inválido.".into());
    }
    let source = storage
        .game_corpus_sample(&game_sha256, 100)
        .map_err(|error| error.to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        const TEXT_LIMIT: usize = 20_000;
        let mut corpus = String::new();
        let mut sampled_dialog_count = 0;
        let mut corrected_dialog_count = 0;
        let mut raw_dialog_count = 0;
        let mut text_character_count: usize = 0;
        let mut period_start: Option<i64> = None;
        let mut period_end: Option<i64> = None;
        let mut sample_truncated = source.total_dialog_count > source.dialogs.len() as u64;
        for dialog in source.dialogs {
            let has_correction = dialog
                .corrected_text
                .as_deref()
                .is_some_and(|corrected| corrected != dialog.raw_text);
            let text = dialog
                .corrected_text
                .as_deref()
                .unwrap_or(&dialog.raw_text)
                .trim();
            if text.is_empty() {
                continue;
            }
            let separator_size = usize::from(!corpus.is_empty());
            let available =
                TEXT_LIMIT.saturating_sub(text_character_count.saturating_add(separator_size));
            if available == 0 {
                sample_truncated = true;
                break;
            }
            let limited_text = text.chars().take(available).collect::<String>();
            let included_characters = limited_text.chars().count();
            if included_characters < text.chars().count() || dialog.text_truncated {
                sample_truncated = true;
            }
            if !corpus.is_empty() {
                corpus.push('\n');
                text_character_count += 1;
            }
            corpus.push_str(&limited_text);
            text_character_count += included_characters;
            sampled_dialog_count += 1;
            if has_correction {
                corrected_dialog_count += 1;
            } else {
                raw_dialog_count += 1;
            }
            period_start = Some(
                period_start.map_or(dialog.captured_at, |value| value.min(dialog.captured_at)),
            );
            period_end =
                Some(period_end.map_or(dialog.captured_at, |value| value.max(dialog.captured_at)));
        }
        let tokens = kotobaboy_japanese_nlp::analyze(&corpus)
            .map_err(|error| error.to_string())?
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
            .collect();
        Ok(GameCorpusAnalysis {
            game_sha256,
            total_dialog_count: source.total_dialog_count,
            sampled_dialog_count,
            corrected_dialog_count,
            raw_dialog_count,
            text_character_count: corpus.chars().count(),
            period_start,
            period_end,
            sample_limit: 100,
            text_limit: TEXT_LIMIT,
            sample_truncated,
            dictionary_version: kotobaboy_japanese_nlp::dictionary_version().to_owned(),
            grammar_ruleset_version: kotobaboy_japanese_nlp::grammar_ruleset_version().to_owned(),
            tokens,
        })
    })
    .await
    .map_err(|error| format!("Análise do corpus não concluiu: {error}"))?
}

#[tauri::command]
pub(crate) fn analyze_japanese_grammar(text: String) -> Result<GrammarAnalysisSummary, String> {
    let (tokens, matches) = kotobaboy_japanese_nlp::grammar::analyze_grammar(&text)
        .map_err(|error| error.to_string())?;
    let patterns = kotobaboy_japanese_nlp::grammar::grammar_patterns()
        .iter()
        .map(|pattern| GrammarPatternSummary {
            id: pattern.id,
            title: pattern.title,
            form: pattern.form,
            explanation_pt_br: pattern.explanation_pt_br,
            conditions_pt_br: pattern.conditions_pt_br,
            register: pattern.register,
            reference_url: pattern.reference_url,
            jlpt_estimate: pattern.jlpt_estimate,
            examples: pattern
                .examples
                .iter()
                .map(|example| GrammarExampleSummary {
                    japanese: example.japanese,
                    note_pt_br: example.note_pt_br,
                })
                .collect(),
        })
        .collect();
    let comparisons = kotobaboy_japanese_nlp::grammar::pattern_comparisons()
        .iter()
        .map(|comparison| PatternComparisonSummary {
            id: comparison.id,
            title: comparison.title,
            pattern_ids: comparison.pattern_ids,
            summary_pt_br: comparison.summary_pt_br,
        })
        .collect();
    Ok(GrammarAnalysisSummary {
        ruleset_version: kotobaboy_japanese_nlp::grammar::GRAMMAR_RULESET_VERSION,
        tokens: tokens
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
            .collect(),
        matches: matches
            .into_iter()
            .map(|found| GrammarMatchSummary {
                pattern_id: found.pattern_id,
                span: GrammarSpanSummary {
                    start_byte: found.span.start_byte,
                    end_byte: found.span.end_byte,
                    start_utf16: found.span.start_utf16,
                    end_utf16: found.span.end_utf16,
                    token_start: found.span.token_start,
                    token_end: found.span.token_end,
                },
                original: found.original,
                expansion_proposal: found.expansion_proposal,
                alternatives_pt_br: found.alternatives_pt_br,
                certainty: found.certainty,
                ruleset_version: found.ruleset_version,
            })
            .collect(),
        patterns,
        comparisons,
    })
}

#[tauri::command]
pub(crate) fn language_data_release(
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Option<String>, String> {
    language.release().map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn grammar_ruleset_version() -> String {
    kotobaboy_japanese_nlp::grammar_ruleset_version().to_owned()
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
pub(crate) fn lookup_kanji_strokes(
    literal: String,
    language: State<'_, kotobaboy_storage::LanguageDatabase>,
) -> Result<Option<kotobaboy_storage::KanjiStrokeData>, String> {
    language
        .lookup_kanji_strokes(&literal)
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
        super::ocr::remove_local_capture(&app, &hash)
            .map_err(|error| format!("Dialogo removido; falha ao remover imagem local: {error}"))?;
    }
    Ok(removed)
}

#[cfg(test)]
mod translation_job_tests {
    use super::{TranslationJobs, request_translation_cancellation, valid_translation_request_id};
    use std::sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    };

    #[test]
    fn translation_job_clones_share_cancellation_state() {
        let jobs = TranslationJobs::default();
        let worker_jobs = jobs.clone();
        let cancellation = Arc::new(AtomicBool::new(false));
        let mut registry = jobs.0.lock().expect("translation registry lock");
        registry
            .active
            .insert("request-1".to_owned(), Arc::clone(&cancellation));
        drop(registry);

        let worker_registry = worker_jobs.0.lock().expect("translation registry lock");
        let active_cancellation = worker_registry.active.get("request-1");
        assert!(active_cancellation.is_some());
        if let Some(active_cancellation) = active_cancellation {
            active_cancellation.store(true, Ordering::Release);
        }
        assert!(cancellation.load(Ordering::Acquire));
    }

    #[test]
    fn translation_request_ids_are_bounded_and_transport_safe() {
        assert!(valid_translation_request_id("request-123-abc"));
        assert!(!valid_translation_request_id(""));
        assert!(!valid_translation_request_id("request/one"));
        assert!(!valid_translation_request_id(&"x".repeat(129)));
    }

    #[test]
    fn cancellation_queue_remains_bounded() {
        let jobs = TranslationJobs::default();
        let mut registry = jobs.0.lock().expect("translation registry lock");
        for index in 0..64 {
            assert!(request_translation_cancellation(
                &mut registry,
                format!("request-{index}")
            ));
        }
        assert_eq!(registry.cancelled_before_start.len(), 64);
        assert!(!request_translation_cancellation(
            &mut registry,
            "request-over-limit".to_owned()
        ));
    }
}

#[cfg(test)]
mod adventure_session_tests {
    use super::new_app_session;
    use emulator_contracts::{Platform, RomIdentity};
    use kotobaboy_storage::AppStorage;
    use std::path::Path;

    #[test]
    fn app_session_tracks_play_session_rotation_and_explicit_close() {
        let storage = AppStorage::in_memory().unwrap();
        let game = RomIdentity {
            sha256: "a".repeat(64),
            platform: Platform::Gb,
            size_bytes: 32 * 1024,
        };
        storage
            .register_game(&game, Path::new("homebrew.gb"))
            .unwrap();
        let session = new_app_session();
        let app_id = session.id.clone();
        assert_eq!(session.current_session_id().unwrap(), app_id);

        session.start_game_session(&storage, &game.sha256).unwrap();
        let first_id = session.current_session_id().unwrap();
        assert!(first_id.starts_with(&format!("{app_id}-game-")));
        session.start_game_session(&storage, &game.sha256).unwrap();
        let second_id = session.current_session_id().unwrap();
        assert_ne!(first_id, second_id);
        session.end_game_session(&storage, "app-closed").unwrap();
        assert_eq!(session.current_session_id().unwrap(), app_id);

        let events = storage
            .list_adventure_timeline(&kotobaboy_storage::AdventureTimelineQuery {
                game_sha256: Some(game.sha256.clone()),
                profile_id: None,
                session_id: None,
                search: None,
                cursor: None,
                limit: 100,
            })
            .unwrap();
        assert_eq!(
            events
                .iter()
                .filter(|event| event.event_type == "sessionStarted")
                .count(),
            2
        );
        assert_eq!(
            events
                .iter()
                .filter(|event| event.event_type == "sessionEnded")
                .count(),
            2
        );
    }
}
