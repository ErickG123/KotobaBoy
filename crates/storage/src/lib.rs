use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use emulator_contracts::{Platform, RomIdentity};
use rusqlite::{Connection, OptionalExtension, params};
use unicode_normalization::UnicodeNormalization;

#[derive(Debug)]
pub enum StorageError {
    Sqlite(rusqlite::Error),
    UnsupportedSchema(i64),
    Poisoned,
    InvalidInput(&'static str),
}

impl std::fmt::Display for StorageError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Sqlite(error) => write!(f, "SQLite: {error}"),
            Self::UnsupportedSchema(version) => {
                write!(f, "schema de banco não suportado: {version}")
            }
            Self::Poisoned => f.write_str("lock do banco de dados indisponível"),
            Self::InvalidInput(message) => f.write_str(message),
        }
    }
}

impl std::error::Error for StorageError {}

impl From<rusqlite::Error> for StorageError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Sqlite(error)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GameRecord {
    pub sha256: String,
    pub path: PathBuf,
    pub platform: Platform,
    pub size_bytes: u64,
    pub last_played_unix: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DialogRecord {
    pub id: i64,
    pub game_sha256: String,
    pub session_id: String,
    pub raw_text: String,
    pub corrected_text: Option<String>,
    pub ocr_model: Option<String>,
    pub crop_sha256: Option<String>,
    pub roi_x: Option<u32>,
    pub roi_y: Option<u32>,
    pub roi_width: Option<u32>,
    pub roi_height: Option<u32>,
    pub frame_width: Option<u32>,
    pub frame_height: Option<u32>,
    pub preprocessing: Option<String>,
    pub ocr_elapsed_ms: Option<u64>,
    pub captured_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RecentDialogRecord {
    pub id: i64,
    pub session_id: String,
    pub raw_text: String,
    pub corrected_text: Option<String>,
    pub captured_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameCorpusDialog {
    pub id: i64,
    pub raw_text: String,
    pub corrected_text: Option<String>,
    pub captured_at: i64,
    pub text_truncated: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyCorrectedSource {
    pub dialog_id: i64,
    pub game_sha256: String,
    pub corrected_text: String,
    pub captured_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameCorpusSource {
    pub total_dialog_count: u64,
    pub dialogs: Vec<GameCorpusDialog>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OcrCaptureMetadata {
    pub crop_sha256: String,
    pub roi_x: u32,
    pub roi_y: u32,
    pub roi_width: u32,
    pub roi_height: u32,
    pub frame_width: u32,
    pub frame_height: u32,
    pub preprocessing: String,
    pub ocr_elapsed_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TranslationRecord {
    pub provider: String,
    pub model: String,
    pub source_text: String,
    pub context: String,
    pub provider_version: String,
    pub translated_text: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslationRevision {
    pub id: i64,
    pub game_sha256: String,
    pub source_text: String,
    pub context: String,
    pub natural_text: String,
    pub literal_text: Option<String>,
    pub explanation_text: Option<String>,
    pub restored_from_id: Option<i64>,
    pub reviewed_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlossaryEntry {
    pub id: i64,
    pub game_sha256: Option<String>,
    pub source_term: String,
    pub reading: Option<String>,
    pub preferred_translation: String,
    pub aliases: Vec<String>,
    pub note: Option<String>,
    pub exclude_from_review: bool,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeEntity {
    pub id: i64,
    pub game_sha256: String,
    pub entity_type: String,
    pub canonical_name: String,
    pub aliases: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeAssertion {
    pub id: i64,
    pub entity_id: i64,
    pub game_sha256: String,
    pub session_id: String,
    pub dialog_id: i64,
    pub statement: String,
    pub origin: String,
    pub source_text: String,
    pub captured_at: i64,
    pub deleted_at: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeAssertionRevision {
    pub id: i64,
    pub assertion_id: i64,
    pub statement: String,
    pub origin: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeakerProfile {
    pub id: i64,
    pub game_sha256: String,
    pub entity_id: i64,
    pub pronouns: Option<String>,
    pub honorifics: Option<String>,
    pub formality: Option<String>,
    pub contractions: Option<String>,
    pub dialect: Option<String>,
    pub recurring_expressions: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeakerProfileDraft {
    pub entity_id: i64,
    pub pronouns: Option<String>,
    pub honorifics: Option<String>,
    pub formality: Option<String>,
    pub contractions: Option<String>,
    pub dialect: Option<String>,
    pub recurring_expressions: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DialogSpeakerAssignment {
    pub dialog_id: i64,
    pub speaker_profile_id: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextBundle {
    pub dialog_ids: Vec<i64>,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearnerProfile {
    pub id: String,
    pub name: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningItemKey {
    pub item_type: String,
    pub lemma: String,
    pub reading: Option<String>,
    pub sense_key: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum KnowledgeDimension {
    Recognition,
    Meaning,
    Reading,
    SentenceUse,
    Retention,
    Writing,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningEvidence {
    pub event_id: String,
    pub profile_id: String,
    pub item: LearningItemKey,
    pub dimension: KnowledgeDimension,
    pub event_type: String,
    pub correct: Option<bool>,
    pub game_sha256: Option<String>,
    pub dialog_id: Option<i64>,
    pub occurred_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningEvidenceRecord {
    pub event_id: String,
    pub profile_id: String,
    pub item: LearningItemKey,
    pub dimension: KnowledgeDimension,
    pub event_type: String,
    pub correct: Option<bool>,
    pub game_sha256: Option<String>,
    pub dialog_id: Option<i64>,
    pub occurred_at: i64,
    pub excluded_at: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyLearningAggregate {
    pub utc_day: String,
    pub exposures: u32,
    pub lookups: u32,
    pub reveals: u32,
    pub answers: u32,
    pub correct_answers: u32,
    pub self_assessments: u32,
    pub srs_reviews: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyReviewGoal {
    pub profile_id: String,
    pub target: u32,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeEstimate {
    pub item: LearningItemKey,
    pub dimension: KnowledgeDimension,
    pub status: String,
    pub evidence_count: u32,
    pub correct_count: u32,
    pub policy_version: String,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KanjiStrokeData {
    pub literal: String,
    pub view_box: [f64; 4],
    pub stroke_count: u32,
    pub strokes: Vec<KanjiStrokeReference>,
    pub dataset_release: String,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KanjiStrokeReference {
    pub order: u32,
    pub path: String,
    pub r#type: String,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyCardInput {
    pub profile_id: String,
    pub card_type: String,
    pub front: String,
    pub back: String,
    pub source_text: Option<String>,
    pub game_sha256: Option<String>,
    pub dialog_id: Option<i64>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedStrokePoint {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KanjiHandwritingAttemptInput {
    pub profile_id: String,
    pub literal: String,
    pub dataset_release: String,
    pub strokes: Vec<Vec<NormalizedStrokePoint>>,
    pub feedback_status: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KanjiHandwritingAttempt {
    pub id: i64,
    pub profile_id: String,
    pub literal: String,
    pub dataset_release: String,
    pub strokes: Vec<Vec<NormalizedStrokePoint>>,
    pub feedback_status: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadingCaptureInput {
    pub profile_id: String,
    pub source_kind: String,
    pub content_hash: String,
    pub display_name: String,
    pub text_snapshot: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadingCapture {
    pub id: i64,
    pub profile_id: String,
    pub source_kind: String,
    pub content_hash: String,
    pub display_name: String,
    pub text_snapshot: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadingPositionInput {
    pub profile_id: String,
    pub edition_hash: String,
    pub page_index: u32,
    pub direction: String,
    pub zoom_percent: u8,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadingPosition {
    pub profile_id: String,
    pub edition_hash: String,
    pub page_index: u32,
    pub direction: String,
    pub zoom_percent: u8,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyAttemptInput {
    pub event_id: String,
    pub profile_id: String,
    pub objective: String,
    pub answer: String,
    pub correct: bool,
    pub exercise_snapshot: String,
    pub rubric_snapshot: String,
    pub item: LearningItemKey,
    pub game_sha256: String,
    pub dialog_id: i64,
    pub source_text: String,
    pub occurred_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyAttempt {
    pub event_id: String,
    pub profile_id: String,
    pub objective: String,
    pub answer: String,
    pub correct: bool,
    pub exercise_snapshot: String,
    pub rubric_snapshot: String,
    pub item: LearningItemKey,
    pub game_sha256: String,
    pub dialog_id: Option<i64>,
    pub occurred_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyCard {
    pub id: i64,
    pub profile_id: String,
    pub card_type: String,
    pub front: String,
    pub back: String,
    pub source_text: Option<String>,
    pub game_sha256: Option<String>,
    pub dialog_id: Option<i64>,
    pub due_at: i64,
    pub interval_days: u32,
    pub repetitions: u32,
    pub ease_milli: u32,
    pub algorithm_version: String,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudySchedule {
    pub due_at: i64,
    pub interval_days: u32,
    pub repetitions: u32,
    pub ease_milli: u32,
    pub algorithm_version: String,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdventureEvent {
    pub event_id: String,
    pub event_type: String,
    pub game_sha256: Option<String>,
    pub session_id: Option<String>,
    pub profile_id: Option<String>,
    pub dialog_id: Option<i64>,
    pub title: String,
    pub detail: String,
    pub occurred_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineCursor {
    pub occurred_at: i64,
    pub event_id: String,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdventureTimelineQuery {
    pub game_sha256: Option<String>,
    pub profile_id: Option<String>,
    pub session_id: Option<String>,
    pub search: Option<String>,
    pub cursor: Option<TimelineCursor>,
    pub limit: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdventureSessionSummary {
    pub session_id: String,
    pub game_sha256: Option<String>,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub end_reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmulatorTimelineEventInput {
    pub event_id: String,
    pub event_type: String,
    pub game_sha256: String,
    pub session_id: String,
    pub title: String,
    pub detail: String,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonalNoteInput {
    pub id: Option<i64>,
    pub profile_id: String,
    pub game_sha256: Option<String>,
    pub session_id: Option<String>,
    pub dialog_id: Option<i64>,
    pub title: String,
    pub note: String,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextBookmarkInput {
    pub id: Option<i64>,
    pub profile_id: String,
    pub game_sha256: Option<String>,
    pub session_id: Option<String>,
    pub dialog_id: Option<i64>,
    pub title: String,
    pub context_text: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VocabularyRecord {
    pub id: i64,
    pub game_sha256: Option<String>,
    pub surface: String,
    pub lemma: Option<String>,
    pub reading: Option<String>,
    pub source_phrase: Option<String>,
    pub created_at: i64,
}

#[derive(Clone)]
pub struct AppStorage {
    connection: Arc<Mutex<Connection>>,
    database_path: Option<PathBuf>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseBackupInspection {
    pub schema_version: u32,
    pub supported_schema_version: u32,
    pub format_version: u32,
    pub created_at: i64,
    pub requires_migration: bool,
}

pub struct LanguageDatabase {
    connection: Option<Mutex<Connection>>,
}

impl LanguageDatabase {
    pub fn open_optional(path: impl AsRef<Path>) -> Self {
        let path = path.as_ref();
        let connection = if path.is_file() {
            Connection::open_with_flags(
                path,
                rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY
                    | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
            )
            .ok()
            .map(Mutex::new)
        } else {
            None
        };
        Self { connection }
    }

    pub fn is_ready(&self) -> bool {
        self.connection.is_some()
    }

    pub fn release(&self) -> Result<Option<String>, StorageError> {
        let Some(connection) = &self.connection else {
            return Ok(None);
        };
        let connection = connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection
            .query_row(
                "SELECT value FROM metadata WHERE key='release'",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(Into::into)
    }

    pub fn lookup_words(
        &self,
        term: &str,
        limit: usize,
    ) -> Result<Vec<serde_json::Value>, StorageError> {
        let Some(connection) = &self.connection else {
            return Ok(Vec::new());
        };
        if term.is_empty() || term.chars().count() > 100 {
            return Ok(Vec::new());
        }
        let connection = connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare("SELECT w.payload FROM words w JOIN word_forms f ON f.entry_id=w.entry_id WHERE f.term=?1 OR f.reading=?1 GROUP BY w.entry_id ORDER BY w.entry_id LIMIT ?2")?;
        let rows = statement.query_map(
            params![term, i64::try_from(limit.min(50)).unwrap_or(50)],
            |row| row.get::<_, String>(0),
        )?;
        rows.map(|row| {
            let value = row?;
            serde_json::from_str(&value).map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(
                    0,
                    rusqlite::types::Type::Text,
                    Box::new(error),
                )
            })
        })
        .collect::<Result<Vec<_>, _>>()
        .map_err(Into::into)
    }

    pub fn lookup_kanji(&self, literal: &str) -> Result<Option<serde_json::Value>, StorageError> {
        let Some(connection) = &self.connection else {
            return Ok(None);
        };
        if literal.chars().count() != 1 {
            return Ok(None);
        }
        let connection = connection.lock().map_err(|_| StorageError::Poisoned)?;
        let raw: Option<String> = connection
            .query_row(
                "SELECT payload FROM kanji WHERE literal=?1",
                [literal],
                |row| row.get(0),
            )
            .optional()?;
        raw.map(|value| {
            serde_json::from_str(&value).map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(
                    0,
                    rusqlite::types::Type::Text,
                    Box::new(error),
                )
            })
        })
        .transpose()
        .map_err(Into::into)
    }

    pub fn lookup_kanji_strokes(
        &self,
        literal: &str,
    ) -> Result<Option<KanjiStrokeData>, StorageError> {
        let Some(connection) = &self.connection else {
            return Ok(None);
        };
        if literal.chars().count() != 1 {
            return Ok(None);
        }
        let connection = connection.lock().map_err(|_| StorageError::Poisoned)?;
        let has_dataset: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='kanji_strokes')",
            [],
            |row| row.get(0),
        )?;
        if !has_dataset {
            return Ok(None);
        }
        let payload: Option<String> = connection
            .query_row(
                "SELECT payload FROM kanji_strokes WHERE literal=?1",
                [literal],
                |row| row.get(0),
            )
            .optional()?;
        payload
            .map(|json| {
                serde_json::from_str(&json)
                    .map_err(|_| StorageError::InvalidInput("referência de traços inválida"))
            })
            .transpose()
    }
}

impl AppStorage {
    pub fn open(path: impl AsRef<Path>) -> Result<Self, StorageError> {
        let path = path.as_ref().to_path_buf();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|error| {
                StorageError::Sqlite(rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
            })?;
        }
        let connection = Connection::open(&path)?;
        connection.busy_timeout(Duration::from_secs(3))?;
        connection.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")?;
        migrate(&connection)?;
        Ok(Self {
            connection: Arc::new(Mutex::new(connection)),
            database_path: Some(path),
        })
    }

    pub fn backup_database(
        &self,
        destination: impl AsRef<Path>,
        created_at: i64,
    ) -> Result<i64, StorageError> {
        let source = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut copy = Connection::open(destination)?;
        {
            let backup = rusqlite::backup::Backup::new(&source, &mut copy)?;
            backup.run_to_completion(128, Duration::from_millis(20), None)?;
        }
        copy.execute_batch("PRAGMA journal_mode=DELETE;")?;
        let schema_version: i64 = copy.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        copy.execute_batch("CREATE TABLE kotobaboy_backup_manifest (schema_version INTEGER NOT NULL, created_at INTEGER NOT NULL, format_version INTEGER NOT NULL);")?;
        copy.execute(
            "INSERT INTO kotobaboy_backup_manifest VALUES (?1, ?2, 1)",
            params![schema_version, created_at],
        )?;
        let integrity: String = copy.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
        if integrity != "ok" {
            return Err(StorageError::InvalidInput(
                "cÃ³pia de seguranÃ§a falhou na verificaÃ§Ã£o de integridade",
            ));
        }
        Ok(schema_version)
    }

    pub fn schema_version(&self) -> Result<i64, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(Into::into)
    }

    pub fn inspect_database_backup(
        path: impl AsRef<Path>,
        supported_schema_version: i64,
    ) -> Result<DatabaseBackupInspection, StorageError> {
        let connection = Connection::open_with_flags(
            path,
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
        )?;
        let integrity: String =
            connection.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
        if integrity != "ok" {
            return Err(StorageError::InvalidInput(
                "backup reprovado em PRAGMA integrity_check",
            ));
        }

        let manifest_exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='kotobaboy_backup_manifest')",
            [],
            |row| row.get(0),
        )?;
        if !manifest_exists {
            return Err(StorageError::InvalidInput("manifesto de backup ausente"));
        }
        let manifest_rows: i64 = connection.query_row(
            "SELECT COUNT(*) FROM kotobaboy_backup_manifest",
            [],
            |row| row.get(0),
        )?;
        if manifest_rows != 1 {
            return Err(StorageError::InvalidInput(
                "manifesto de backup precisa conter exatamente um registro",
            ));
        }
        let (manifest_schema, created_at, format_version): (i64, i64, i64) = connection.query_row(
            "SELECT schema_version,created_at,format_version FROM kotobaboy_backup_manifest",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )?;
        let database_schema: i64 =
            connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if manifest_schema != database_schema {
            return Err(StorageError::InvalidInput(
                "versão do manifesto não corresponde ao banco",
            ));
        }
        if format_version != 1 {
            return Err(StorageError::InvalidInput(
                "versão de formato do backup não suportada",
            ));
        }
        if database_schema < 1 || database_schema > supported_schema_version {
            return Err(StorageError::UnsupportedSchema(database_schema));
        }
        let required_tables = [
            ("games", 1),
            ("dialogs", 1),
            ("vocabulary", 1),
            ("translations", 2),
            ("glossary_entries", 6),
            ("knowledge_entities", 7),
            ("knowledge_assertions", 7),
            ("learner_profiles", 8),
            ("learning_items", 8),
            ("learning_events", 8),
            ("study_cards", 9),
            ("study_review_events", 9),
            ("study_attempts", 13),
            ("personal_notes", 10),
            ("context_bookmarks", 10),
            ("study_goals", 11),
            ("kanji_handwriting_attempts", 17),
            ("reading_captures", 18),
            ("reading_positions", 19),
            ("translation_revisions", 20),
            ("knowledge_assertion_revisions", 21),
            ("speaker_profiles", 23),
            ("dialog_speaker_assignments", 23),
        ];
        for (table, introduced_in) in required_tables {
            if database_schema < introduced_in {
                continue;
            }
            let exists: bool = connection.query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name=?1)",
                [table],
                |row| row.get(0),
            )?;
            if !exists {
                return Err(StorageError::InvalidInput(
                    "backup sem uma tabela exigida pelo schema declarado",
                ));
            }
        }
        let schema_version = u32::try_from(database_schema)
            .map_err(|_| StorageError::UnsupportedSchema(database_schema))?;
        let supported_schema_version = u32::try_from(supported_schema_version)
            .map_err(|_| StorageError::UnsupportedSchema(supported_schema_version))?;
        Ok(DatabaseBackupInspection {
            schema_version,
            supported_schema_version,
            format_version: u32::try_from(format_version)
                .map_err(|_| StorageError::UnsupportedSchema(format_version))?,
            created_at,
            requires_migration: schema_version < supported_schema_version,
        })
    }

    pub fn restore_database_backup(
        &self,
        source_path: impl AsRef<Path>,
    ) -> Result<PathBuf, StorageError> {
        let database_path = self
            .database_path
            .as_ref()
            .ok_or(StorageError::InvalidInput(
                "restore requer banco persistente",
            ))?;
        let supported_schema = self.schema_version()?;
        Self::inspect_database_backup(&source_path, supported_schema)?;
        let parent = database_path.parent().ok_or(StorageError::InvalidInput(
            "diretorio do banco indisponivel",
        ))?;
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| StorageError::InvalidInput("relogio do sistema invalido"))?
            .as_nanos();
        let rollback_path = parent.join(format!("kotobaboy-pre-restore-{stamp}.kbbackup"));
        let staging_path = parent.join(format!("kotobaboy-restore-{stamp}.sqlite3"));
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut rollback_ready = false;
        let mut replacement_started = false;
        let result = (|| {
            backup_connection(&connection, &rollback_path, unix_timestamp())?;
            rollback_ready = true;
            let source = Connection::open_with_flags(
                source_path.as_ref(),
                rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY
                    | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
            )?;
            let mut staging = Connection::open(&staging_path)?;
            {
                let backup = rusqlite::backup::Backup::new(&source, &mut staging)?;
                backup.run_to_completion(128, Duration::from_millis(20), None)?;
            }
            staging.execute_batch("DROP TABLE kotobaboy_backup_manifest;")?;
            staging.execute_batch("PRAGMA foreign_keys=ON;")?;
            migrate(&staging)?;
            validate_database_integrity(&staging)?;
            let mut restore_error = None;
            replacement_started = true;
            {
                let backup = rusqlite::backup::Backup::new(&staging, &mut connection)?;
                if let Err(error) = backup.run_to_completion(128, Duration::from_millis(20), None) {
                    restore_error = Some(StorageError::from(error));
                }
            }
            if let Some(error) = restore_error {
                rollback_database(&rollback_path, &mut connection)?;
                return Err(error);
            }
            connection.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
            validate_database_integrity(&connection)?;
            Ok(())
        })();
        let _ = std::fs::remove_file(&staging_path);
        if result.is_err() {
            if rollback_ready && replacement_started {
                let _ = rollback_database(&rollback_path, &mut connection);
            } else {
                let _ = std::fs::remove_file(&rollback_path);
            }
        }
        result.map(|()| rollback_path)
    }

    pub fn in_memory() -> Result<Self, StorageError> {
        let connection = Connection::open_in_memory()?;
        connection.execute_batch("PRAGMA foreign_keys = ON;")?;
        migrate(&connection)?;
        Ok(Self {
            connection: Arc::new(Mutex::new(connection)),
            database_path: None,
        })
    }

    pub fn register_game(&self, identity: &RomIdentity, path: &Path) -> Result<(), StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO games (sha256, path, platform, size_bytes, added_at, last_played_at)
             VALUES (?1, ?2, ?3, ?4, unixepoch(), unixepoch())
             ON CONFLICT(sha256) DO UPDATE SET path=excluded.path, platform=excluded.platform,
                 size_bytes=excluded.size_bytes, last_played_at=unixepoch()",
            params![
                identity.sha256,
                path.to_string_lossy(),
                platform_name(identity.platform),
                i64::try_from(identity.size_bytes)
                    .map_err(|_| StorageError::UnsupportedSchema(i64::MAX))?
            ],
        )?;
        Ok(())
    }

    pub fn list_games(&self) -> Result<Vec<GameRecord>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT sha256, path, platform, size_bytes, last_played_at FROM games ORDER BY last_played_at DESC, added_at DESC",
        )?;
        let rows = statement.query_map([], |row| {
            let platform: String = row.get(2)?;
            Ok(GameRecord {
                sha256: row.get(0)?,
                path: PathBuf::from(row.get::<_, String>(1)?),
                platform: parse_platform(&platform).ok_or_else(|| {
                    rusqlite::Error::FromSqlConversionFailure(
                        2,
                        rusqlite::types::Type::Text,
                        format!("plataforma inválida no catálogo: {platform}").into(),
                    )
                })?,
                size_bytes: u64::try_from(row.get::<_, i64>(3)?).map_err(|error| {
                    rusqlite::Error::FromSqlConversionFailure(
                        3,
                        rusqlite::types::Type::Integer,
                        Box::new(error),
                    )
                })?,
                last_played_unix: row.get(4)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn remove_game(&self, sha256: &str) -> Result<bool, StorageError> {
        self.remove_game_with_captures(sha256)
            .map(|(removed, _)| removed)
    }

    pub fn remove_game_with_captures(
        &self,
        sha256: &str,
    ) -> Result<(bool, Vec<String>), StorageError> {
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let mut statement = transaction.prepare(
            "SELECT crop_sha256 FROM dialogs WHERE game_sha256=?1 AND crop_sha256 IS NOT NULL",
        )?;
        let captures = statement
            .query_map([sha256], |row| row.get::<_, String>(0))?
            .collect::<Result<HashSet<_>, _>>()?;
        drop(statement);
        let removed = transaction.execute("DELETE FROM games WHERE sha256=?1", [sha256])? == 1;
        let mut orphaned_captures = Vec::new();
        if removed {
            for hash in captures {
                let still_referenced: bool = transaction.query_row(
                    "SELECT EXISTS(SELECT 1 FROM dialogs WHERE crop_sha256=?1)",
                    [&hash],
                    |row| row.get(0),
                )?;
                if !still_referenced {
                    orphaned_captures.push(hash);
                }
            }
        }
        transaction.commit()?;
        Ok((removed, orphaned_captures))
    }

    pub fn capture_hashes(&self) -> Result<HashSet<String>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection
            .prepare("SELECT DISTINCT crop_sha256 FROM dialogs WHERE crop_sha256 IS NOT NULL")?;
        let hashes = statement
            .query_map([], |row| row.get::<_, String>(0))?
            .collect::<Result<HashSet<_>, _>>()?;
        Ok(hashes)
    }

    pub fn game_path(&self, sha256: &str) -> Result<Option<PathBuf>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection
            .query_row("SELECT path FROM games WHERE sha256=?1", [sha256], |row| {
                row.get::<_, String>(0).map(PathBuf::from)
            })
            .optional()
            .map_err(Into::into)
    }

    pub fn save_dialog(
        &self,
        game_sha256: &str,
        raw_text: &str,
        corrected_text: &str,
        ocr_model: &str,
    ) -> Result<i64, StorageError> {
        self.save_dialog_with_capture(game_sha256, raw_text, corrected_text, ocr_model, None)
    }

    pub fn save_dialog_with_capture(
        &self,
        game_sha256: &str,
        raw_text: &str,
        corrected_text: &str,
        ocr_model: &str,
        capture: Option<&OcrCaptureMetadata>,
    ) -> Result<i64, StorageError> {
        self.save_dialog_in_session(
            game_sha256,
            raw_text,
            corrected_text,
            ocr_model,
            capture,
            &chrono_unix().to_string(),
        )
    }

    pub fn save_dialog_in_session(
        &self,
        game_sha256: &str,
        raw_text: &str,
        corrected_text: &str,
        ocr_model: &str,
        capture: Option<&OcrCaptureMetadata>,
        session_id: &str,
    ) -> Result<i64, StorageError> {
        if session_id.is_empty() || session_id.len() > 128 {
            return Err(StorageError::InvalidInput("sessao de dialogo invalida"));
        }
        if let Some(capture) = capture {
            let fits_frame = capture.roi_width > 0
                && capture.roi_height > 0
                && capture.frame_width > 0
                && capture.frame_height > 0
                && capture
                    .roi_x
                    .checked_add(capture.roi_width)
                    .is_some_and(|right| right <= capture.frame_width)
                && capture
                    .roi_y
                    .checked_add(capture.roi_height)
                    .is_some_and(|bottom| bottom <= capture.frame_height);
            let valid_hash = capture.crop_sha256.len() == 64
                && capture
                    .crop_sha256
                    .bytes()
                    .all(|byte| byte.is_ascii_hexdigit());
            let valid_preprocessing = matches!(
                capture.preprocessing.as_str(),
                "original"
                    | "nearest-2x"
                    | "nearest-4x"
                    | "nearest-6x"
                    | "gray-contrast-4x"
                    | "threshold-4x"
            );
            if !fits_frame || !valid_hash || !valid_preprocessing || capture.ocr_elapsed_ms > 90_000
            {
                return Err(StorageError::InvalidInput(
                    "metadados da captura OCR invalidos",
                ));
            }
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO dialogs (game_sha256, session_id, raw_text, corrected_text, ocr_model, crop_sha256, roi_x, roi_y, roi_width, roi_height, frame_width, frame_height, preprocessing, ocr_elapsed_ms, captured_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, unixepoch())",
            params![game_sha256, session_id, raw_text, corrected_text, ocr_model,
                capture.map(|value| value.crop_sha256.as_str()), capture.map(|value| value.roi_x), capture.map(|value| value.roi_y),
                capture.map(|value| value.roi_width), capture.map(|value| value.roi_height), capture.map(|value| value.frame_width),
                capture.map(|value| value.frame_height), capture.map(|value| value.preprocessing.as_str()), capture.map(|value| value.ocr_elapsed_ms as i64)],
        )?;
        Ok(connection.last_insert_rowid())
    }

    pub fn recent_translation_context(
        &self,
        game_sha256: &str,
        session_id: &str,
    ) -> Result<String, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT COALESCE(NULLIF(trim(corrected_text), ''), raw_text) FROM dialogs WHERE game_sha256=?1 AND session_id=?2 ORDER BY id DESC LIMIT 3",
        )?;
        let rows = statement.query_map(params![game_sha256, session_id], |row| {
            row.get::<_, String>(0)
        })?;
        let mut phrases = rows.collect::<Result<Vec<_>, _>>()?;
        phrases.reverse();
        let context = phrases.join("\n");
        let total_chars = context.chars().count();
        if total_chars <= 1_000 {
            return Ok(context);
        }
        Ok(context.chars().skip(total_chars - 1_000).collect())
    }

    pub fn latest_session_dialog_id(
        &self,
        game_sha256: &str,
        session_id: &str,
    ) -> Result<Option<i64>, StorageError> {
        validate_game_hash(game_sha256)?;
        if session_id.is_empty() || session_id.len() > 128 {
            return Err(StorageError::InvalidInput("sessão inválida"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection
            .query_row(
                "SELECT MAX(id) FROM dialogs WHERE game_sha256=?1 AND session_id=?2",
                params![game_sha256, session_id],
                |row| row.get(0),
            )
            .map_err(Into::into)
    }

    pub fn list_dialogs(&self, game_sha256: &str) -> Result<Vec<DialogRecord>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare("SELECT id, game_sha256, session_id, raw_text, corrected_text, ocr_model, crop_sha256, roi_x, roi_y, roi_width, roi_height, frame_width, frame_height, preprocessing, ocr_elapsed_ms, captured_at FROM dialogs WHERE game_sha256=?1 ORDER BY captured_at DESC, id DESC")?;
        let rows = statement.query_map([game_sha256], |row| {
            Ok(DialogRecord {
                id: row.get(0)?,
                game_sha256: row.get(1)?,
                session_id: row.get(2)?,
                raw_text: row.get(3)?,
                corrected_text: row.get(4)?,
                ocr_model: row.get(5)?,
                crop_sha256: row.get(6)?,
                roi_x: row.get(7)?,
                roi_y: row.get(8)?,
                roi_width: row.get(9)?,
                roi_height: row.get(10)?,
                frame_width: row.get(11)?,
                frame_height: row.get(12)?,
                preprocessing: row.get(13)?,
                ocr_elapsed_ms: row.get::<_, Option<i64>>(14)?.map(|value| value as u64),
                captured_at: row.get(15)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn list_recent_dialogs(
        &self,
        game_sha256: &str,
        limit: usize,
    ) -> Result<Vec<RecentDialogRecord>, StorageError> {
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id,session_id,substr(raw_text,1,4001),CASE WHEN corrected_text IS NULL THEN NULL ELSE substr(corrected_text,1,4001) END,captured_at FROM dialogs WHERE game_sha256=?1 ORDER BY captured_at DESC,id DESC LIMIT ?2",
        )?;
        let rows = statement.query_map(
            params![
                game_sha256,
                i64::try_from(limit.clamp(1, 100)).unwrap_or(100)
            ],
            |row| {
                Ok(RecentDialogRecord {
                    id: row.get(0)?,
                    session_id: row.get(1)?,
                    raw_text: row.get(2)?,
                    corrected_text: row.get(3)?,
                    captured_at: row.get(4)?,
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn game_corpus_sample(
        &self,
        game_sha256: &str,
        limit: usize,
    ) -> Result<GameCorpusSource, StorageError> {
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let total_dialog_count: i64 = connection.query_row(
            "SELECT COUNT(*) FROM dialogs WHERE game_sha256=?1",
            [game_sha256],
            |row| row.get(0),
        )?;
        let mut statement = connection.prepare(
            "SELECT id, substr(raw_text,1,20001), CASE WHEN corrected_text IS NULL THEN NULL ELSE substr(corrected_text,1,20001) END, captured_at, length(COALESCE(corrected_text,raw_text))>20000 FROM dialogs WHERE game_sha256=?1 ORDER BY captured_at DESC,id DESC LIMIT ?2",
        )?;
        let rows = statement.query_map(
            params![
                game_sha256,
                i64::try_from(limit.clamp(1, 100)).unwrap_or(100)
            ],
            |row| {
                Ok(GameCorpusDialog {
                    id: row.get(0)?,
                    raw_text: row.get(1)?,
                    corrected_text: row.get(2)?,
                    captured_at: row.get(3)?,
                    text_truncated: row.get(4)?,
                })
            },
        )?;
        Ok(GameCorpusSource {
            total_dialog_count: u64::try_from(total_dialog_count).unwrap_or(0),
            dialogs: rows.collect::<Result<Vec<_>, _>>()?,
        })
    }

    pub fn update_dialog_correction(
        &self,
        id: i64,
        corrected_text: &str,
    ) -> Result<bool, StorageError> {
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let previous_text: Option<String> = transaction
            .query_row(
                "SELECT COALESCE(corrected_text, raw_text) FROM dialogs WHERE id=?1",
                [id],
                |row| row.get(0),
            )
            .optional()?;
        let Some(previous_text) = previous_text else {
            transaction.commit()?;
            return Ok(false);
        };
        transaction.execute(
            "UPDATE dialogs SET corrected_text=?1, correction_confirmed=1 WHERE id=?2",
            params![corrected_text, id],
        )?;
        if previous_text != corrected_text {
            transaction.execute("DELETE FROM translations WHERE dialog_id=?1", [id])?;
        }
        transaction.commit()?;
        Ok(true)
    }

    pub fn remove_dialog(&self, id: i64) -> Result<(bool, Option<String>), StorageError> {
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let crop_sha256: Option<String> = transaction
            .query_row("SELECT crop_sha256 FROM dialogs WHERE id=?1", [id], |row| {
                row.get(0)
            })
            .optional()?
            .flatten();
        let removed = transaction.execute("DELETE FROM dialogs WHERE id=?1", [id])? == 1;
        let orphaned_capture = if removed {
            if let Some(hash) = crop_sha256 {
                let still_referenced: bool = transaction.query_row(
                    "SELECT EXISTS(SELECT 1 FROM dialogs WHERE crop_sha256=?1)",
                    [&hash],
                    |row| row.get(0),
                )?;
                (!still_referenced).then_some(hash)
            } else {
                None
            }
        } else {
            None
        };
        transaction.commit()?;
        Ok((removed, orphaned_capture))
    }

    pub fn save_translation(
        &self,
        dialog_id: i64,
        provider: &str,
        model: &str,
        context: &str,
        provider_version: &str,
        text: &str,
    ) -> Result<(), StorageError> {
        if context.chars().count() > 1_000 {
            return Err(StorageError::InvalidInput(
                "contexto de traducao excede 1.000 caracteres",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let source_text: String = connection.query_row(
            "SELECT COALESCE(corrected_text, raw_text) FROM dialogs WHERE id=?1",
            [dialog_id],
            |row| row.get(0),
        )?;
        connection.execute(
            "INSERT INTO translations (dialog_id, provider, model, source_text, context, provider_version, translated_text, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, unixepoch()) ON CONFLICT(dialog_id, source_text, context, provider, model, provider_version) DO UPDATE SET translated_text=excluded.translated_text, created_at=excluded.created_at",
            params![dialog_id, provider, model, source_text, context, provider_version, text],
        )?;
        Ok(())
    }

    pub fn list_translations(
        &self,
        dialog_id: i64,
    ) -> Result<Vec<TranslationRecord>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare("SELECT provider, model, source_text, context, provider_version, translated_text, created_at FROM translations WHERE dialog_id=?1 ORDER BY created_at DESC")?;
        let rows = statement.query_map([dialog_id], |row| {
            Ok(TranslationRecord {
                provider: row.get(0)?,
                model: row.get(1)?,
                source_text: row.get(2)?,
                context: row.get(3)?,
                provider_version: row.get(4)?,
                translated_text: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn cached_translation(
        &self,
        source_text: &str,
        context: &str,
        provider: &str,
        model: &str,
        provider_version: &str,
    ) -> Result<Option<String>, StorageError> {
        if source_text.chars().count() > 20_000 || context.chars().count() > 1_000 {
            return Ok(None);
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection
            .query_row(
                "SELECT translated_text FROM translations WHERE source_text=?1 AND context=?2 AND provider=?3 AND model=?4 AND provider_version=?5 ORDER BY created_at DESC, id DESC LIMIT 1",
                params![source_text, context, provider, model, provider_version],
                |row| row.get(0),
            )
            .optional()
            .map_err(Into::into)
    }

    pub fn save_translation_revision(
        &self,
        dialog_id: i64,
        context: &str,
        natural_text: &str,
        literal_text: Option<&str>,
        explanation_text: Option<&str>,
    ) -> Result<i64, StorageError> {
        validate_translation_variants(context, natural_text, literal_text, explanation_text)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let (game_sha256, source_text): (String, String) = connection.query_row(
            "SELECT d.game_sha256,COALESCE(d.corrected_text,d.raw_text) FROM dialogs d WHERE d.id=?1",
            [dialog_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;
        connection.execute(
            "INSERT INTO translation_revisions(game_sha256,source_text,context,natural_text,literal_text,explanation_text,reviewed_at) VALUES(?1,?2,?3,?4,?5,?6,unixepoch())",
            params![game_sha256, source_text, context, natural_text, literal_text, explanation_text],
        )?;
        Ok(connection.last_insert_rowid())
    }

    pub fn list_translation_revisions(
        &self,
        dialog_id: i64,
    ) -> Result<Vec<TranslationRevision>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id,game_sha256,source_text,context,natural_text,literal_text,explanation_text,restored_from_id,reviewed_at FROM translation_revisions WHERE game_sha256=(SELECT game_sha256 FROM dialogs WHERE id=?1) AND source_text=(SELECT COALESCE(corrected_text,raw_text) FROM dialogs WHERE id=?1) ORDER BY id DESC LIMIT 50",
        )?;
        let rows = statement.query_map([dialog_id], |row| {
            Ok(TranslationRevision {
                id: row.get(0)?,
                game_sha256: row.get(1)?,
                source_text: row.get(2)?,
                context: row.get(3)?,
                natural_text: row.get(4)?,
                literal_text: row.get(5)?,
                explanation_text: row.get(6)?,
                restored_from_id: row.get(7)?,
                reviewed_at: row.get(8)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn restore_translation_revision(
        &self,
        dialog_id: i64,
        revision_id: i64,
    ) -> Result<i64, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let (game_sha256, source_text): (String, String) = connection.query_row(
            "SELECT game_sha256,COALESCE(corrected_text,raw_text) FROM dialogs WHERE id=?1",
            [dialog_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;
        let source: (String, String, String, Option<String>, Option<String>) = connection.query_row(
            "SELECT source_text,context,natural_text,literal_text,explanation_text FROM translation_revisions WHERE id=?1 AND game_sha256=?2",
            params![revision_id, game_sha256],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?)),
        )?;
        if source.0 != source_text {
            return Err(StorageError::InvalidInput(
                "a revisão pertence a outro texto corrigido",
            ));
        }
        connection.execute(
            "INSERT INTO translation_revisions(game_sha256,source_text,context,natural_text,literal_text,explanation_text,restored_from_id,reviewed_at) VALUES(?1,?2,?3,?4,?5,?6,?7,unixepoch())",
            params![game_sha256, source_text, source.1, source.2, source.3, source.4, revision_id],
        )?;
        Ok(connection.last_insert_rowid())
    }

    pub fn reviewed_translation(
        &self,
        game_sha256: &str,
        source_text: &str,
        context: &str,
    ) -> Result<Option<String>, StorageError> {
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection
            .query_row(
                "SELECT natural_text FROM translation_revisions WHERE game_sha256=?1 AND source_text=?2 AND context=?3 ORDER BY id DESC LIMIT 1",
                params![game_sha256, source_text, context],
                |row| row.get(0),
            )
            .optional()
            .map_err(Into::into)
    }
    pub fn list_glossary(
        &self,
        game_sha256: Option<&str>,
    ) -> Result<Vec<GlossaryEntry>, StorageError> {
        if let Some(hash) = game_sha256 {
            validate_game_hash(hash)?;
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id, game_sha256, source_term, reading, preferred_translation, aliases, note, exclude_from_review, updated_at FROM glossary_entries WHERE game_sha256 IS NULL OR game_sha256=?1 ORDER BY game_sha256 IS NOT NULL, source_term COLLATE NOCASE LIMIT 1000",
        )?;
        let rows = statement.query_map([game_sha256], |row| {
            let aliases_json: String = row.get(5)?;
            let aliases = serde_json::from_str(&aliases_json).map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(
                    5,
                    rusqlite::types::Type::Text,
                    Box::new(error),
                )
            })?;
            Ok(GlossaryEntry {
                id: row.get(0)?,
                game_sha256: row.get(1)?,
                source_term: row.get(2)?,
                reading: row.get(3)?,
                preferred_translation: row.get(4)?,
                aliases,
                note: row.get(6)?,
                exclude_from_review: row.get::<_, i64>(7)? != 0,
                updated_at: row.get(8)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn upsert_glossary_entry(&self, entry: &GlossaryEntry) -> Result<i64, StorageError> {
        validate_glossary_entry(entry)?;
        let aliases = serde_json::to_string(&entry.aliases)
            .map_err(|_| StorageError::InvalidInput("aliases do glossário inválidos"))?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO glossary_entries (game_sha256, source_term, reading, preferred_translation, aliases, note, exclude_from_review, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, unixepoch()) ON CONFLICT DO UPDATE SET reading=excluded.reading, preferred_translation=excluded.preferred_translation, aliases=excluded.aliases, note=excluded.note, exclude_from_review=excluded.exclude_from_review, updated_at=unixepoch()",
            params![entry.game_sha256, entry.source_term, entry.reading, entry.preferred_translation, aliases, entry.note, i64::from(entry.exclude_from_review)],
        )?;
        connection.query_row(
            "SELECT id FROM glossary_entries WHERE source_term=?1 AND ((game_sha256 IS NULL AND ?2 IS NULL) OR game_sha256=?2)",
            params![entry.source_term, entry.game_sha256],
            |row| row.get(0),
        ).map_err(Into::into)
    }

    pub fn remove_glossary_entry(&self, id: i64) -> Result<bool, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        Ok(connection.execute("DELETE FROM glossary_entries WHERE id=?1", [id])? == 1)
    }

    pub fn import_glossary_entries(
        &self,
        entries: &[GlossaryEntry],
    ) -> Result<usize, StorageError> {
        if entries.len() > 1_000 {
            return Err(StorageError::InvalidInput(
                "importação do glossário excede 1.000 entradas",
            ));
        }
        for entry in entries {
            validate_glossary_entry(entry)?;
        }
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let mut imported = 0;
        for entry in entries {
            let aliases = serde_json::to_string(&entry.aliases)
                .map_err(|_| StorageError::InvalidInput("aliases do glossário inválidos"))?;
            imported += transaction.execute(
                "INSERT INTO glossary_entries (game_sha256, source_term, reading, preferred_translation, aliases, note, exclude_from_review, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, unixepoch()) ON CONFLICT DO UPDATE SET reading=excluded.reading, preferred_translation=excluded.preferred_translation, aliases=excluded.aliases, note=excluded.note, exclude_from_review=excluded.exclude_from_review, updated_at=unixepoch()",
                params![entry.game_sha256, entry.source_term, entry.reading, entry.preferred_translation, aliases, entry.note, i64::from(entry.exclude_from_review)],
            )?;
        }
        transaction.commit()?;
        Ok(imported)
    }

    pub fn matching_glossary(
        &self,
        game_sha256: Option<&str>,
        text: &str,
        limit: usize,
    ) -> Result<Vec<GlossaryEntry>, StorageError> {
        if let Some(hash) = game_sha256 {
            validate_game_hash(hash)?;
        }
        let entries = self.list_glossary(game_sha256)?;
        let mut matches = Vec::new();
        let mut matched_sources = HashSet::new();
        for entry in entries.into_iter().rev() {
            if std::iter::once(entry.source_term.as_str())
                .chain(entry.aliases.iter().map(String::as_str))
                .any(|term| !term.is_empty() && text.contains(term))
            {
                if matched_sources.insert(entry.source_term.clone()) {
                    matches.push(entry);
                }
                if matches.len() >= limit.min(32) {
                    break;
                }
            }
        }
        Ok(matches)
    }

    pub fn save_knowledge_entity(
        &self,
        game_sha256: &str,
        entity_type: &str,
        canonical_name: &str,
        aliases: &[String],
    ) -> Result<i64, StorageError> {
        validate_game_hash(game_sha256)?;
        if !matches!(
            entity_type,
            "character" | "place" | "item" | "mission" | "event" | "term"
        ) || canonical_name.trim().is_empty()
            || canonical_name.chars().count() > 100
            || aliases.len() > 16
            || aliases
                .iter()
                .any(|alias| alias.trim().is_empty() || alias.chars().count() > 100)
        {
            return Err(StorageError::InvalidInput(
                "entidade de conhecimento fora dos limites",
            ));
        }
        let aliases_json = serde_json::to_string(aliases)
            .map_err(|_| StorageError::InvalidInput("aliases inválidos"))?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO knowledge_entities (game_sha256, entity_type, canonical_name, aliases, created_at) VALUES (?1, ?2, ?3, ?4, unixepoch()) ON CONFLICT(game_sha256, entity_type, canonical_name) DO UPDATE SET aliases=excluded.aliases",
            params![game_sha256, entity_type, canonical_name, aliases_json],
        )?;
        connection.query_row(
            "SELECT id FROM knowledge_entities WHERE game_sha256=?1 AND entity_type=?2 AND canonical_name=?3",
            params![game_sha256, entity_type, canonical_name], |row| row.get(0),
        ).map_err(Into::into)
    }

    pub fn list_knowledge_entities(
        &self,
        game_sha256: &str,
    ) -> Result<Vec<KnowledgeEntity>, StorageError> {
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare("SELECT id, game_sha256, entity_type, canonical_name, aliases FROM knowledge_entities WHERE game_sha256=?1 ORDER BY canonical_name COLLATE NOCASE LIMIT 500")?;
        let rows = statement.query_map([game_sha256], |row| {
            let aliases_json: String = row.get(4)?;
            let aliases = serde_json::from_str(&aliases_json).map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(
                    4,
                    rusqlite::types::Type::Text,
                    Box::new(error),
                )
            })?;
            Ok(KnowledgeEntity {
                id: row.get(0)?,
                game_sha256: row.get(1)?,
                entity_type: row.get(2)?,
                canonical_name: row.get(3)?,
                aliases,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn list_knowledge_assertions(
        &self,
        game_sha256: &str,
    ) -> Result<Vec<KnowledgeAssertion>, StorageError> {
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare("SELECT a.id, a.entity_id, a.game_sha256, a.session_id, a.dialog_id, a.statement, a.origin, COALESCE(d.corrected_text,d.raw_text), d.captured_at, a.deleted_at FROM knowledge_assertions a JOIN dialogs d ON d.id=a.dialog_id WHERE a.game_sha256=?1 ORDER BY a.dialog_id DESC, a.id DESC LIMIT 1_000")?;
        let rows = statement.query_map([game_sha256], |row| {
            Ok(KnowledgeAssertion {
                id: row.get(0)?,
                entity_id: row.get(1)?,
                game_sha256: row.get(2)?,
                session_id: row.get(3)?,
                dialog_id: row.get(4)?,
                statement: row.get(5)?,
                origin: row.get(6)?,
                source_text: row.get(7)?,
                captured_at: row.get(8)?,
                deleted_at: row.get(9)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn list_knowledge_assertion_revisions(
        &self,
        game_sha256: &str,
        assertion_id: i64,
    ) -> Result<Vec<KnowledgeAssertionRevision>, StorageError> {
        validate_game_hash(game_sha256)?;
        if assertion_id <= 0 {
            return Err(StorageError::InvalidInput("afirmação inválida"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT r.id, r.assertion_id, r.statement, r.origin, r.created_at FROM knowledge_assertion_revisions r JOIN knowledge_assertions a ON a.id=r.assertion_id WHERE a.game_sha256=?1 AND a.id=?2 ORDER BY r.id DESC LIMIT 100",
        )?;
        let rows = statement.query_map(params![game_sha256, assertion_id], |row| {
            Ok(KnowledgeAssertionRevision {
                id: row.get(0)?,
                assertion_id: row.get(1)?,
                statement: row.get(2)?,
                origin: row.get(3)?,
                created_at: row.get(4)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn list_speaker_profiles(
        &self,
        game_sha256: &str,
    ) -> Result<Vec<SpeakerProfile>, StorageError> {
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id,game_sha256,entity_id,pronouns,honorifics,formality,contractions,dialect,recurring_expressions FROM speaker_profiles WHERE game_sha256=?1 ORDER BY entity_id LIMIT 500",
        )?;
        let rows = statement.query_map([game_sha256], |row| {
            let expressions_json: String = row.get(8)?;
            let recurring_expressions =
                serde_json::from_str(&expressions_json).map_err(|error| {
                    rusqlite::Error::FromSqlConversionFailure(
                        8,
                        rusqlite::types::Type::Text,
                        Box::new(error),
                    )
                })?;
            Ok(SpeakerProfile {
                id: row.get(0)?,
                game_sha256: row.get(1)?,
                entity_id: row.get(2)?,
                pronouns: row.get(3)?,
                honorifics: row.get(4)?,
                formality: row.get(5)?,
                contractions: row.get(6)?,
                dialect: row.get(7)?,
                recurring_expressions,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn save_speaker_profile(
        &self,
        game_sha256: &str,
        draft: &SpeakerProfileDraft,
    ) -> Result<i64, StorageError> {
        validate_game_hash(game_sha256)?;
        if draft.entity_id <= 0
            || draft.recurring_expressions.len() > 32
            || draft
                .recurring_expressions
                .iter()
                .any(|value| value.trim().is_empty() || value.chars().count() > 120)
        {
            return Err(StorageError::InvalidInput(
                "perfil de fala fora dos limites",
            ));
        }
        for value in [
            &draft.pronouns,
            &draft.honorifics,
            &draft.formality,
            &draft.contractions,
            &draft.dialect,
        ]
        .into_iter()
        .flatten()
        {
            if value.chars().count() > 240 {
                return Err(StorageError::InvalidInput(
                    "perfil de fala fora dos limites",
                ));
            }
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let character_matches: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM knowledge_entities WHERE id=?1 AND game_sha256=?2 AND entity_type='character')",
            params![draft.entity_id, game_sha256], |row| row.get(0),
        )?;
        if !character_matches {
            return Err(StorageError::InvalidInput(
                "o perfil de fala deve pertencer a um personagem do mesmo jogo",
            ));
        }
        let expressions_json = serde_json::to_string(&draft.recurring_expressions)
            .map_err(|_| StorageError::InvalidInput("expressões recorrentes inválidas"))?;
        connection.execute(
            "INSERT INTO speaker_profiles(game_sha256,entity_id,pronouns,honorifics,formality,contractions,dialect,recurring_expressions,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,unixepoch()) ON CONFLICT(game_sha256,entity_id) DO UPDATE SET pronouns=excluded.pronouns,honorifics=excluded.honorifics,formality=excluded.formality,contractions=excluded.contractions,dialect=excluded.dialect,recurring_expressions=excluded.recurring_expressions,updated_at=excluded.updated_at",
            params![game_sha256, draft.entity_id, draft.pronouns, draft.honorifics, draft.formality, draft.contractions, draft.dialect, expressions_json],
        )?;
        let id = connection.query_row(
            "SELECT id FROM speaker_profiles WHERE game_sha256=?1 AND entity_id=?2",
            params![game_sha256, draft.entity_id],
            |row| row.get(0),
        )?;
        Ok(id)
    }

    pub fn list_dialog_speaker_assignments(
        &self,
        game_sha256: &str,
    ) -> Result<Vec<DialogSpeakerAssignment>, StorageError> {
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT a.dialog_id,a.speaker_profile_id FROM dialog_speaker_assignments a JOIN dialogs d ON d.id=a.dialog_id WHERE d.game_sha256=?1 ORDER BY a.dialog_id DESC LIMIT 1000",
        )?;
        let rows = statement.query_map([game_sha256], |row| {
            Ok(DialogSpeakerAssignment {
                dialog_id: row.get(0)?,
                speaker_profile_id: row.get(1)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn assign_dialog_speaker(
        &self,
        game_sha256: &str,
        dialog_id: i64,
        speaker_profile_id: Option<i64>,
    ) -> Result<(), StorageError> {
        validate_game_hash(game_sha256)?;
        if dialog_id <= 0 || speaker_profile_id.is_some_and(|id| id <= 0) {
            return Err(StorageError::InvalidInput("atribuição de falante inválida"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let dialog_matches: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2)",
            params![dialog_id, game_sha256],
            |row| row.get(0),
        )?;
        if !dialog_matches {
            return Err(StorageError::InvalidInput(
                "o diálogo não pertence a este jogo",
            ));
        }
        if let Some(profile_id) = speaker_profile_id {
            let profile_matches: bool = connection.query_row(
                "SELECT EXISTS(SELECT 1 FROM speaker_profiles WHERE id=?1 AND game_sha256=?2)",
                params![profile_id, game_sha256],
                |row| row.get(0),
            )?;
            if !profile_matches {
                return Err(StorageError::InvalidInput(
                    "o perfil de fala não pertence a este jogo",
                ));
            }
            connection.execute("INSERT INTO dialog_speaker_assignments(dialog_id,speaker_profile_id,assigned_at) VALUES(?1,?2,unixepoch()) ON CONFLICT(dialog_id) DO UPDATE SET speaker_profile_id=excluded.speaker_profile_id,assigned_at=excluded.assigned_at", params![dialog_id,profile_id])?;
        } else {
            connection.execute(
                "DELETE FROM dialog_speaker_assignments WHERE dialog_id=?1",
                [dialog_id],
            )?;
        }
        Ok(())
    }

    pub fn revise_knowledge_assertion(
        &self,
        game_sha256: &str,
        assertion_id: i64,
        statement: &str,
        origin: &str,
    ) -> Result<(), StorageError> {
        validate_game_hash(game_sha256)?;
        if assertion_id <= 0
            || statement.trim().is_empty()
            || statement.chars().count() > 1_000
            || !matches!(origin, "observation" | "inference" | "humanConfirmed")
        {
            return Err(StorageError::InvalidInput(
                "afirmação revisada fora dos limites",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.unchecked_transaction()?;
        let current: Option<(String, String)> = transaction
            .query_row(
                "SELECT statement, origin FROM knowledge_assertions WHERE id=?1 AND game_sha256=?2 AND deleted_at IS NULL",
                params![assertion_id, game_sha256],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let Some((current_statement, current_origin)) = current else {
            return Err(StorageError::InvalidInput("afirmação ativa não encontrada"));
        };
        transaction.execute(
            "INSERT INTO knowledge_assertion_revisions(assertion_id,statement,origin,created_at) VALUES(?1,?2,?3,unixepoch())",
            params![assertion_id, current_statement, current_origin],
        )?;
        transaction.execute(
            "UPDATE knowledge_assertions SET statement=?1, origin=?2 WHERE id=?3 AND game_sha256=?4 AND deleted_at IS NULL",
            params![statement.trim(), origin, assertion_id, game_sha256],
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn archive_knowledge_assertion(
        &self,
        game_sha256: &str,
        assertion_id: i64,
    ) -> Result<(), StorageError> {
        validate_game_hash(game_sha256)?;
        if assertion_id <= 0 {
            return Err(StorageError::InvalidInput("afirmação inválida"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.unchecked_transaction()?;
        let current: Option<(String, String)> = transaction
            .query_row(
                "SELECT statement, origin FROM knowledge_assertions WHERE id=?1 AND game_sha256=?2 AND deleted_at IS NULL",
                params![assertion_id, game_sha256],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let Some((statement, origin)) = current else {
            return Err(StorageError::InvalidInput("afirmação ativa não encontrada"));
        };
        transaction.execute(
            "INSERT INTO knowledge_assertion_revisions(assertion_id,statement,origin,created_at) VALUES(?1,?2,?3,unixepoch())",
            params![assertion_id, statement, origin],
        )?;
        transaction.execute(
            "UPDATE knowledge_assertions SET deleted_at=unixepoch() WHERE id=?1 AND game_sha256=?2 AND deleted_at IS NULL",
            params![assertion_id, game_sha256],
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn restore_knowledge_assertion_revision(
        &self,
        game_sha256: &str,
        assertion_id: i64,
        revision_id: i64,
    ) -> Result<(), StorageError> {
        validate_game_hash(game_sha256)?;
        if assertion_id <= 0 || revision_id <= 0 {
            return Err(StorageError::InvalidInput("revisão de afirmação inválida"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.unchecked_transaction()?;
        let previous: Option<(String, String)> = transaction
            .query_row(
                "SELECT r.statement, r.origin FROM knowledge_assertion_revisions r JOIN knowledge_assertions a ON a.id=r.assertion_id WHERE r.id=?1 AND r.assertion_id=?2 AND a.game_sha256=?3",
                params![revision_id, assertion_id, game_sha256],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let Some((statement, origin)) = previous else {
            return Err(StorageError::InvalidInput(
                "revisão não pertence à afirmação/jogo",
            ));
        };
        let current: Option<(String, String)> = transaction
            .query_row(
                "SELECT statement, origin FROM knowledge_assertions WHERE id=?1 AND game_sha256=?2",
                params![assertion_id, game_sha256],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let Some((current_statement, current_origin)) = current else {
            return Err(StorageError::InvalidInput("afirmação não encontrada"));
        };
        transaction.execute(
            "INSERT INTO knowledge_assertion_revisions(assertion_id,statement,origin,created_at) VALUES(?1,?2,?3,unixepoch())",
            params![assertion_id, current_statement, current_origin],
        )?;
        transaction.execute(
            "UPDATE knowledge_assertions SET statement=?1, origin=?2, deleted_at=NULL WHERE id=?3 AND game_sha256=?4",
            params![statement, origin, assertion_id, game_sha256],
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn save_knowledge_assertion(
        &self,
        entity_id: i64,
        game_sha256: &str,
        session_id: &str,
        dialog_id: i64,
        statement: &str,
        origin: &str,
    ) -> Result<i64, StorageError> {
        validate_game_hash(game_sha256)?;
        if session_id.is_empty()
            || session_id.len() > 128
            || statement.trim().is_empty()
            || statement.chars().count() > 1_000
            || !matches!(origin, "observation" | "inference" | "humanConfirmed")
        {
            return Err(StorageError::InvalidInput(
                "afirmação de conhecimento fora dos limites",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let source_matches: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2 AND session_id=?3) AND EXISTS(SELECT 1 FROM knowledge_entities WHERE id=?4 AND game_sha256=?2)",
            params![dialog_id, game_sha256, session_id, entity_id], |row| row.get(0),
        )?;
        if !source_matches {
            return Err(StorageError::InvalidInput(
                "a fonte e a entidade devem pertencer ao mesmo jogo e sessão",
            ));
        }
        connection.execute(
            "INSERT INTO knowledge_assertions (entity_id, game_sha256, session_id, dialog_id, statement, origin, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, unixepoch())",
            params![entity_id, game_sha256, session_id, dialog_id, statement, origin],
        )?;
        Ok(connection.last_insert_rowid())
    }

    pub fn context_bundle(
        &self,
        game_sha256: &str,
        session_id: &str,
        cursor_dialog_id: i64,
        query: &str,
        max_chars: usize,
    ) -> Result<ContextBundle, StorageError> {
        validate_game_hash(game_sha256)?;
        if session_id.is_empty()
            || session_id.len() > 128
            || query.chars().count() > 500
            || cursor_dialog_id <= 0
        {
            return Err(StorageError::InvalidInput("escopo do contexto inválido"));
        }
        let limit = max_chars.clamp(1, 4_000);
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let cursor_exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2 AND session_id=?3)",
            params![cursor_dialog_id, game_sha256, session_id],
            |row| row.get(0),
        )?;
        if !cursor_exists {
            return Err(StorageError::InvalidInput(
                "cursor não pertence ao jogo e sessão",
            ));
        }
        let mut statement = connection.prepare(
            "SELECT a.id, a.dialog_id, e.canonical_name, a.statement, a.origin FROM knowledge_assertions a JOIN knowledge_entities e ON e.id=a.entity_id JOIN dialogs d ON d.id=a.dialog_id WHERE a.game_sha256=?1 AND a.session_id=?2 AND a.deleted_at IS NULL AND a.dialog_id<=?3 AND (?4='' OR a.statement LIKE '%' || ?4 || '%' OR e.canonical_name LIKE '%' || ?4 || '%') ORDER BY a.dialog_id DESC, a.id DESC LIMIT 128",
        )?;
        let rows = statement
            .query_map(
                params![game_sha256, session_id, cursor_dialog_id, query],
                |row| {
                    Ok((
                        row.get::<_, i64>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                    ))
                },
            )?
            .collect::<Result<Vec<_>, _>>()?;
        let mut text = String::new();
        let mut dialog_ids = Vec::new();
        for (dialog_id, entity, assertion, origin) in rows.into_iter().rev() {
            let line = format!("[{origin}] {entity}: {assertion}\n");
            if text.chars().count() + line.chars().count() > limit {
                continue;
            }
            text.push_str(&line);
            if !dialog_ids.contains(&dialog_id) {
                dialog_ids.push(dialog_id);
            }
        }
        Ok(ContextBundle { dialog_ids, text })
    }

    pub fn create_learner_profile(&self, profile: &LearnerProfile) -> Result<(), StorageError> {
        if profile.id.is_empty()
            || profile.id.len() > 64
            || !profile
                .id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
            || profile.name.trim().is_empty()
            || profile.name.chars().count() > 80
        {
            return Err(StorageError::InvalidInput(
                "perfil de estudo fora dos limites",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO learner_profiles (id, name, created_at) VALUES (?1, ?2, unixepoch())",
            params![profile.id, profile.name],
        )?;
        Ok(())
    }

    pub fn list_learner_profiles(&self) -> Result<Vec<LearnerProfile>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id, name, created_at FROM learner_profiles ORDER BY created_at, id LIMIT 32",
        )?;
        let rows = statement.query_map([], |row| {
            Ok(LearnerProfile {
                id: row.get(0)?,
                name: row.get(1)?,
                created_at: row.get(2)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn delete_learner_profile(&self, profile_id: &str) -> Result<bool, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        Ok(connection.execute("DELETE FROM learner_profiles WHERE id=?1", [profile_id])? == 1)
    }

    pub fn record_learning_evidence(
        &self,
        evidence: &LearningEvidence,
    ) -> Result<bool, StorageError> {
        validate_learning_evidence(evidence)?;
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "INSERT INTO learning_items (profile_id, item_type, lemma, reading, sense_key) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(profile_id, item_type, lemma, reading, sense_key) DO NOTHING",
            params![evidence.profile_id, evidence.item.item_type, evidence.item.lemma, evidence.item.reading.as_deref().unwrap_or(""), evidence.item.sense_key.as_deref().unwrap_or("")],
        )?;
        let item_id: i64 = transaction.query_row(
            "SELECT id FROM learning_items WHERE profile_id=?1 AND item_type=?2 AND lemma=?3 AND reading=?4 AND sense_key=?5",
            params![evidence.profile_id, evidence.item.item_type, evidence.item.lemma, evidence.item.reading.as_deref().unwrap_or(""), evidence.item.sense_key.as_deref().unwrap_or("")],
            |row| row.get(0),
        )?;
        if let (Some(dialog_id), Some(game_sha256)) =
            (evidence.dialog_id, evidence.game_sha256.as_deref())
        {
            let source_valid: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2)",
                params![dialog_id, game_sha256],
                |row| row.get(0),
            )?;
            if !source_valid {
                return Err(StorageError::InvalidInput(
                    "captura de evidência não pertence ao jogo",
                ));
            }
        }
        let inserted = transaction.execute(
            "INSERT OR IGNORE INTO learning_events (event_id, profile_id, item_id, dimension, event_type, correct, game_sha256, dialog_id, occurred_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![evidence.event_id, evidence.profile_id, item_id, dimension_name(evidence.dimension), evidence.event_type, evidence.correct.map(i64::from), evidence.game_sha256, evidence.dialog_id, evidence.occurred_at],
        )? == 1;
        transaction.commit()?;
        Ok(inserted)
    }

    pub fn list_learning_evidence(
        &self,
        profile_id: &str,
        limit: usize,
    ) -> Result<Vec<LearningEvidenceRecord>, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 {
            return Err(StorageError::InvalidInput("perfil invÃ¡lido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT e.event_id,e.profile_id,i.item_type,i.lemma,NULLIF(i.reading,''),NULLIF(i.sense_key,''),e.dimension,e.event_type,e.correct,e.game_sha256,e.dialog_id,e.occurred_at,e.excluded_at FROM learning_events e JOIN learning_items i ON i.id=e.item_id WHERE e.profile_id=?1 ORDER BY e.occurred_at DESC,e.event_id DESC LIMIT ?2",
        )?;
        let rows = statement.query_map(
            params![
                profile_id,
                i64::try_from(limit.clamp(1, 500)).unwrap_or(500)
            ],
            |row| {
                let dimension: String = row.get(6)?;
                let dimension = parse_knowledge_dimension(&dimension).ok_or_else(|| {
                    rusqlite::Error::FromSqlConversionFailure(
                        6,
                        rusqlite::types::Type::Text,
                        Box::new(std::io::Error::other("dimensÃ£o de conhecimento invÃ¡lida")),
                    )
                })?;
                let correct: Option<i64> = row.get(8)?;
                Ok(LearningEvidenceRecord {
                    event_id: row.get(0)?,
                    profile_id: row.get(1)?,
                    item: LearningItemKey {
                        item_type: row.get(2)?,
                        lemma: row.get(3)?,
                        reading: row.get(4)?,
                        sense_key: row.get(5)?,
                    },
                    dimension,
                    event_type: row.get(7)?,
                    correct: correct.map(|value| value == 1),
                    game_sha256: row.get(9)?,
                    dialog_id: row.get(10)?,
                    occurred_at: row.get(11)?,
                    excluded_at: row.get(12)?,
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn set_learning_evidence_excluded(
        &self,
        profile_id: &str,
        event_id: &str,
        excluded: bool,
    ) -> Result<bool, StorageError> {
        if profile_id.is_empty()
            || profile_id.len() > 64
            || event_id.is_empty()
            || event_id.len() > 128
        {
            return Err(StorageError::InvalidInput("evidÃªncia invÃ¡lida"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let changed = connection.execute(
            "UPDATE learning_events SET excluded_at=CASE WHEN ?1 THEN COALESCE(excluded_at,unixepoch()) ELSE NULL END WHERE event_id=?2 AND profile_id=?3",
            params![excluded, event_id, profile_id],
        )?;
        Ok(changed == 1)
    }

    pub fn daily_learning_analytics(
        &self,
        profile_id: &str,
        days: u16,
        game_sha256: Option<&str>,
        now: i64,
    ) -> Result<Vec<DailyLearningAggregate>, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 || !(1..=365).contains(&days) {
            return Err(StorageError::InvalidInput("filtro de analytics invÃ¡lido"));
        }
        if game_sha256.is_some_and(|hash| {
            hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit())
        }) {
            return Err(StorageError::InvalidInput("hash de jogo invÃ¡lido"));
        }
        let start = now.saturating_sub(i64::from(days) * 86_400);
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT date(occurred_at, 'unixepoch') AS utc_day,
                    SUM(event_type='exposure'), SUM(event_type='lookup'), SUM(event_type='reveal'),
                    SUM(event_type IN ('answer','review')),
                    SUM(event_type IN ('answer','review') AND correct=1),
                    SUM(event_type='selfAssessment')
             FROM learning_events
             WHERE profile_id=?1 AND excluded_at IS NULL AND occurred_at>=?2 AND occurred_at<?3
               AND (?4 IS NULL OR game_sha256=?4)
             GROUP BY utc_day ORDER BY utc_day",
        )?;
        let rows = statement.query_map(params![profile_id, start, now, game_sha256], |row| {
            Ok(DailyLearningAggregate {
                utc_day: row.get(0)?,
                exposures: bounded_count(row.get::<_, Option<i64>>(1)?.unwrap_or_default()),
                lookups: bounded_count(row.get::<_, Option<i64>>(2)?.unwrap_or_default()),
                reveals: bounded_count(row.get::<_, Option<i64>>(3)?.unwrap_or_default()),
                answers: bounded_count(row.get::<_, Option<i64>>(4)?.unwrap_or_default()),
                correct_answers: bounded_count(row.get::<_, Option<i64>>(5)?.unwrap_or_default()),
                self_assessments: bounded_count(row.get::<_, Option<i64>>(6)?.unwrap_or_default()),
                srs_reviews: 0,
            })
        })?;
        let mut aggregates = rows.collect::<Result<Vec<_>, _>>()?;
        drop(statement);
        let mut review_statement = connection.prepare(
            "SELECT date(reviewed_at, 'unixepoch'), COUNT(*) FROM study_review_events r
             JOIN study_cards c ON c.id=r.card_id
             WHERE r.profile_id=?1 AND r.reviewed_at>=?2 AND r.reviewed_at<?3
               AND (?4 IS NULL OR c.game_sha256=?4)
             GROUP BY date(reviewed_at, 'unixepoch')",
        )?;
        let review_rows = review_statement
            .query_map(params![profile_id, start, now, game_sha256], |row| {
                Ok((row.get::<_, String>(0)?, bounded_count(row.get(1)?)))
            })?;
        for (day, count) in review_rows.collect::<Result<Vec<_>, _>>()? {
            if let Some(aggregate) = aggregates.iter_mut().find(|entry| entry.utc_day == day) {
                aggregate.srs_reviews = count;
            } else {
                aggregates.push(DailyLearningAggregate {
                    utc_day: day,
                    exposures: 0,
                    lookups: 0,
                    reveals: 0,
                    answers: 0,
                    correct_answers: 0,
                    self_assessments: 0,
                    srs_reviews: count,
                });
            }
        }
        aggregates.sort_by(|left, right| left.utc_day.cmp(&right.utc_day));
        Ok(aggregates)
    }

    pub fn set_daily_review_goal(
        &self,
        profile_id: &str,
        target: u32,
        updated_at: i64,
    ) -> Result<DailyReviewGoal, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 || !(1..=500).contains(&target) {
            return Err(StorageError::InvalidInput(
                "meta diÃ¡ria deve ficar entre 1 e 500",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO study_goals(profile_id,daily_review_target,updated_at) VALUES(?1,?2,?3)
             ON CONFLICT(profile_id) DO UPDATE SET daily_review_target=excluded.daily_review_target, updated_at=excluded.updated_at",
            params![profile_id, target, updated_at],
        )?;
        Ok(DailyReviewGoal {
            profile_id: profile_id.into(),
            target,
            updated_at,
        })
    }

    pub fn daily_review_goal(
        &self,
        profile_id: &str,
    ) -> Result<Option<DailyReviewGoal>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.query_row(
            "SELECT profile_id,daily_review_target,updated_at FROM study_goals WHERE profile_id=?1",
            [profile_id],
            |row| Ok(DailyReviewGoal { profile_id: row.get(0)?, target: row.get(1)?, updated_at: row.get(2)? }),
        ).optional().map_err(Into::into)
    }

    pub fn learning_estimates(
        &self,
        profile_id: &str,
    ) -> Result<Vec<KnowledgeEstimate>, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 {
            return Err(StorageError::InvalidInput("perfil inválido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare("SELECT id, item_type, lemma, reading, sense_key FROM learning_items WHERE profile_id=?1 ORDER BY lemma, item_type LIMIT 500")?;
        let items = statement
            .query_map([profile_id], |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    LearningItemKey {
                        item_type: row.get(1)?,
                        lemma: row.get(2)?,
                        reading: {
                            let value: String = row.get(3)?;
                            (!value.is_empty()).then_some(value)
                        },
                        sense_key: {
                            let value: String = row.get(4)?;
                            (!value.is_empty()).then_some(value)
                        },
                    },
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        let dimensions = [
            KnowledgeDimension::Recognition,
            KnowledgeDimension::Meaning,
            KnowledgeDimension::Reading,
            KnowledgeDimension::SentenceUse,
            KnowledgeDimension::Retention,
            KnowledgeDimension::Writing,
        ];
        let mut estimates = Vec::with_capacity(items.len() * dimensions.len());
        for (item_id, item) in items {
            for dimension in dimensions {
                let (evidence_count, correct_count): (i64, i64) = connection.query_row(
                    "SELECT COUNT(*), COALESCE(SUM(CASE WHEN correct=1 THEN 1 ELSE 0 END),0) FROM learning_events WHERE item_id=?1 AND dimension=?2 AND excluded_at IS NULL AND ((event_type IN ('answer','review','selfAssessment') AND correct IS NOT NULL) OR (dimension='writing' AND event_type='exposure'))",
                    params![item_id, dimension_name(dimension)], |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                let status = if evidence_count == 0 {
                    "unknown"
                } else if evidence_count >= 3 && correct_count * 5 >= evidence_count * 4 {
                    "consolidated"
                } else if evidence_count >= 3 && correct_count * 2 >= evidence_count {
                    "recognized"
                } else {
                    "studying"
                };
                estimates.push(KnowledgeEstimate {
                    item: item.clone(),
                    dimension,
                    status: status.into(),
                    evidence_count: bounded_count(evidence_count),
                    correct_count: bounded_count(correct_count),
                    policy_version: "qualitative-v1".into(),
                });
            }
        }
        Ok(estimates)
    }

    pub fn list_adventure_timeline(
        &self,
        query: &AdventureTimelineQuery,
    ) -> Result<Vec<AdventureEvent>, StorageError> {
        if query.game_sha256.as_deref().is_some_and(|hash| {
            hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit())
        }) || query
            .profile_id
            .as_deref()
            .is_some_and(|profile| profile.is_empty() || profile.len() > 64)
            || query
                .session_id
                .as_deref()
                .is_some_and(|session| session.is_empty() || session.len() > 128)
            || query
                .search
                .as_deref()
                .is_some_and(|text| text.chars().count() > 200)
            || query
                .cursor
                .as_ref()
                .is_some_and(|value| value.event_id.len() > 128)
        {
            return Err(StorageError::InvalidInput(
                "filtro de linha do tempo inválido",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
             "WITH timeline_events AS (
                SELECT 'session-0-start:' || session_id AS event_id, 'sessionStarted' AS event_type, game_sha256, session_id, NULL AS profile_id, NULL AS dialog_id, 'Sessão iniciada' AS title, '' AS detail, started_at AS occurred_at FROM adventure_sessions
                UNION ALL
                SELECT 'session-1-end:' || session_id AS event_id, 'sessionEnded' AS event_type, game_sha256, session_id, NULL AS profile_id, NULL AS dialog_id, CASE end_reason WHEN 'app-closed' THEN 'Aplicativo fechado' WHEN 'ROM trocada' THEN 'ROM trocada' ELSE 'Sessão encerrada' END AS title, '' AS detail, ended_at AS occurred_at FROM adventure_sessions WHERE ended_at IS NOT NULL
                UNION ALL
                SELECT 'dialog:' || id AS event_id, 'dialog' AS event_type, game_sha256, session_id, NULL AS profile_id, id AS dialog_id, COALESCE(corrected_text, raw_text) AS title, raw_text AS detail, captured_at AS occurred_at FROM dialogs
                UNION ALL
                SELECT 'vocabulary:' || v.id, 'vocabulary', v.game_sha256, d.session_id, NULL, v.source_dialog_id, v.surface, COALESCE(v.source_phrase, ''), v.created_at FROM vocabulary v LEFT JOIN dialogs d ON d.id=v.source_dialog_id
                UNION ALL
                SELECT 'review:' || r.id, 'review', c.game_sha256, NULL, r.profile_id, c.dialog_id, c.front, c.back, r.reviewed_at FROM study_review_events r JOIN study_cards c ON c.id=r.card_id
                UNION ALL
                SELECT 'note:' || id, 'note', game_sha256, session_id, profile_id, dialog_id, title, note, updated_at FROM personal_notes
                UNION ALL
                SELECT 'bookmark:' || id, 'bookmark', game_sha256, session_id, profile_id, dialog_id, title, context_text, created_at FROM context_bookmarks
                UNION ALL
                SELECT 'emulator:' || event_id, event_type, game_sha256, session_id, NULL, NULL, title, detail, occurred_at FROM emulator_timeline_events
             )
             SELECT event_id, event_type, game_sha256, session_id, profile_id, dialog_id, title, detail, occurred_at
             FROM timeline_events
             WHERE (?1 IS NULL OR game_sha256=?1 OR (game_sha256 IS NULL AND session_id IS NULL))
               AND (?2 IS NULL OR profile_id=?2 OR profile_id IS NULL)
               AND (?3 IS NULL OR session_id=?3)
               AND (?4='' OR title LIKE '%' || ?4 || '%' OR detail LIKE '%' || ?4 || '%')
               AND (?5 IS NULL OR occurred_at<?5 OR (occurred_at=?5 AND event_id<?6))
             ORDER BY occurred_at DESC, event_id DESC LIMIT ?7",
        )?;
        let rows = statement.query_map(
            params![
                query.game_sha256.as_deref(),
                query.profile_id.as_deref(),
                query.session_id.as_deref(),
                query.search.as_deref().unwrap_or(""),
                query.cursor.as_ref().map(|value| value.occurred_at),
                query
                    .cursor
                    .as_ref()
                    .map_or("", |value| value.event_id.as_str()),
                i64::try_from(query.limit.clamp(1, 100)).unwrap_or(100)
            ],
            |row| {
                Ok(AdventureEvent {
                    event_id: row.get(0)?,
                    event_type: row.get(1)?,
                    game_sha256: row.get(2)?,
                    session_id: row.get(3)?,
                    profile_id: row.get(4)?,
                    dialog_id: row.get(5)?,
                    title: row.get(6)?,
                    detail: row.get(7)?,
                    occurred_at: row.get(8)?,
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn list_adventure_sessions(
        &self,
        game_sha256: Option<&str>,
        limit: usize,
    ) -> Result<Vec<AdventureSessionSummary>, StorageError> {
        if game_sha256.is_some_and(|hash| {
            hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit())
        }) {
            return Err(StorageError::InvalidInput("filtro de jogo inválido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT session_id,game_sha256,started_at,ended_at,end_reason
             FROM adventure_sessions
             WHERE (?1 IS NULL OR game_sha256=?1)
             ORDER BY started_at DESC,session_id DESC LIMIT ?2",
        )?;
        let rows = statement.query_map(
            params![
                game_sha256,
                i64::try_from(limit.clamp(1, 500)).unwrap_or(500)
            ],
            |row| {
                Ok(AdventureSessionSummary {
                    session_id: row.get(0)?,
                    game_sha256: row.get(1)?,
                    started_at: row.get(2)?,
                    ended_at: row.get(3)?,
                    end_reason: row.get(4)?,
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn record_emulator_timeline_event(
        &self,
        event: &EmulatorTimelineEventInput,
    ) -> Result<(), StorageError> {
        let allowed_type = matches!(
            event.event_type.as_str(),
            "screenshot" | "saveState" | "rewind"
        );
        if event.event_id.is_empty()
            || event.event_id.len() > 128
            || !event
                .event_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
            || !allowed_type
            || event.game_sha256.len() != 64
            || !event
                .game_sha256
                .bytes()
                .all(|byte| byte.is_ascii_hexdigit())
            || validate_adventure_session_id(&event.session_id).is_err()
            || event.title.trim().is_empty()
            || event.title.chars().count() > 120
            || event.detail.chars().count() > 500
            || event.title.chars().any(char::is_control)
            || event.detail.chars().any(char::is_control)
        {
            return Err(StorageError::InvalidInput("evento de emulação inválido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let session_matches: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM adventure_sessions WHERE session_id=?1 AND game_sha256=?2)",
            params![event.session_id, event.game_sha256],
            |row| row.get(0),
        )?;
        if !session_matches {
            return Err(StorageError::InvalidInput("sessão não corresponde ao jogo"));
        }
        connection.execute(
            "INSERT OR IGNORE INTO emulator_timeline_events(event_id,event_type,game_sha256,session_id,title,detail,occurred_at)
             VALUES (?1,?2,?3,?4,?5,?6,unixepoch())",
            params![event.event_id, event.event_type, event.game_sha256, event.session_id, event.title.trim(), event.detail.trim()],
        )?;
        Ok(())
    }

    pub fn rotate_adventure_session(
        &self,
        previous_session_id: Option<&str>,
        session_id: &str,
        game_sha256: &str,
    ) -> Result<i64, StorageError> {
        validate_adventure_session_id(session_id)?;
        if game_sha256.len() != 64 || !game_sha256.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err(StorageError::InvalidInput("hash do jogo inválido"));
        }
        if previous_session_id.is_some_and(|previous| {
            validate_adventure_session_id(previous).is_err() || previous == session_id
        }) {
            return Err(StorageError::InvalidInput("sessão anterior inválida"));
        }
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let started_at: i64 = transaction.query_row("SELECT unixepoch()", [], |row| row.get(0))?;
        if let Some(previous) = previous_session_id {
            transaction.execute(
                "UPDATE adventure_sessions SET ended_at=?1, end_reason='ROM trocada' WHERE session_id=?2 AND ended_at IS NULL",
                params![started_at, previous],
            )?;
        }
        transaction.execute(
            "INSERT INTO adventure_sessions(session_id,game_sha256,started_at) VALUES (?1,?2,?3)",
            params![session_id, game_sha256, started_at],
        )?;
        transaction.commit()?;
        Ok(started_at)
    }

    pub fn end_adventure_session(
        &self,
        session_id: &str,
        reason: &str,
    ) -> Result<bool, StorageError> {
        validate_adventure_session_id(session_id)?;
        if !matches!(reason, "app-closed" | "ROM trocada") {
            return Err(StorageError::InvalidInput(
                "motivo de encerramento inválido",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let changed = connection.execute(
            "UPDATE adventure_sessions SET ended_at=unixepoch(),end_reason=?1 WHERE session_id=?2 AND ended_at IS NULL",
            params![reason, session_id],
        )?;
        Ok(changed == 1)
    }

    pub fn save_personal_note(&self, note: &PersonalNoteInput) -> Result<i64, StorageError> {
        validate_personal_context(
            &note.profile_id,
            note.game_sha256.as_deref(),
            note.session_id.as_deref(),
            note.dialog_id,
            &note.title,
            &note.note,
            5_000,
        )?;
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        validate_timeline_source(
            &transaction,
            note.game_sha256.as_deref(),
            note.session_id.as_deref(),
            note.dialog_id,
        )?;
        let id = if let Some(id) = note.id {
            let changed = transaction.execute(
                "UPDATE personal_notes SET game_sha256=?1, session_id=?2, dialog_id=?3, title=?4, note=?5, updated_at=unixepoch() WHERE id=?6 AND profile_id=?7",
                params![note.game_sha256, note.session_id, note.dialog_id, note.title.trim(), note.note.trim(), id, note.profile_id],
            )?;
            if changed == 0 {
                return Err(StorageError::InvalidInput(
                    "anotação não encontrada para este perfil",
                ));
            }
            id
        } else {
            transaction.execute(
                "INSERT INTO personal_notes (profile_id, game_sha256, session_id, dialog_id, title, note, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, unixepoch(), unixepoch())",
                params![note.profile_id, note.game_sha256, note.session_id, note.dialog_id, note.title.trim(), note.note.trim()],
            )?;
            transaction.last_insert_rowid()
        };
        transaction.commit()?;
        Ok(id)
    }

    pub fn remove_personal_note(&self, profile_id: &str, id: i64) -> Result<bool, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        Ok(connection.execute(
            "DELETE FROM personal_notes WHERE id=?1 AND profile_id=?2",
            params![id, profile_id],
        )? == 1)
    }

    pub fn save_context_bookmark(
        &self,
        bookmark: &ContextBookmarkInput,
    ) -> Result<i64, StorageError> {
        validate_personal_context(
            &bookmark.profile_id,
            bookmark.game_sha256.as_deref(),
            bookmark.session_id.as_deref(),
            bookmark.dialog_id,
            &bookmark.title,
            &bookmark.context_text,
            20_000,
        )?;
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        validate_timeline_source(
            &transaction,
            bookmark.game_sha256.as_deref(),
            bookmark.session_id.as_deref(),
            bookmark.dialog_id,
        )?;
        let id = if let Some(id) = bookmark.id {
            let changed = transaction.execute(
                "UPDATE context_bookmarks SET game_sha256=?1, session_id=?2, dialog_id=?3, title=?4, context_text=?5 WHERE id=?6 AND profile_id=?7",
                params![bookmark.game_sha256, bookmark.session_id, bookmark.dialog_id, bookmark.title.trim(), bookmark.context_text.trim(), id, bookmark.profile_id],
            )?;
            if changed == 0 {
                return Err(StorageError::InvalidInput(
                    "marcador não encontrado para este perfil",
                ));
            }
            id
        } else {
            transaction.execute(
                "INSERT INTO context_bookmarks (profile_id, game_sha256, session_id, dialog_id, title, context_text, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, unixepoch())",
                params![bookmark.profile_id, bookmark.game_sha256, bookmark.session_id, bookmark.dialog_id, bookmark.title.trim(), bookmark.context_text.trim()],
            )?;
            transaction.last_insert_rowid()
        };
        transaction.commit()?;
        Ok(id)
    }

    pub fn remove_context_bookmark(&self, profile_id: &str, id: i64) -> Result<bool, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        Ok(connection.execute(
            "DELETE FROM context_bookmarks WHERE id=?1 AND profile_id=?2",
            params![id, profile_id],
        )? == 1)
    }

    pub fn save_study_card(&self, card: &StudyCardInput) -> Result<i64, StorageError> {
        if card.profile_id.is_empty()
            || card.profile_id.len() > 64
            || card.front.trim().is_empty()
            || card.front.chars().count() > 2_000
            || card.back.trim().is_empty()
            || card.back.chars().count() > 4_000
            || card
                .source_text
                .as_ref()
                .is_some_and(|text| text.chars().count() > 20_000)
            || !matches!(
                card.card_type.as_str(),
                "word" | "phrase" | "kanji" | "grammar" | "audio"
            )
            || card.game_sha256.as_ref().is_some_and(|hash| {
                hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit())
            })
        {
            return Err(StorageError::InvalidInput(
                "cartão de estudo fora dos limites",
            ));
        }
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        if let (Some(dialog_id), Some(game_sha256)) = (card.dialog_id, card.game_sha256.as_deref())
        {
            let source_valid: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2)",
                params![dialog_id, game_sha256],
                |row| row.get(0),
            )?;
            if !source_valid {
                return Err(StorageError::InvalidInput(
                    "captura de origem não pertence ao jogo",
                ));
            }
        } else if card.dialog_id.is_some() {
            return Err(StorageError::InvalidInput("captura de origem sem jogo"));
        }
        let existing: Option<i64> = transaction
            .query_row(
                "SELECT id FROM study_cards WHERE profile_id=?1 AND card_type=?2 AND front=?3 AND back=?4 AND COALESCE(source_text,'')=COALESCE(?5,'') ORDER BY id LIMIT 1",
                params![card.profile_id, card.card_type, card.front.trim(), card.back.trim(), card.source_text],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(id) = existing {
            transaction.commit()?;
            return Ok(id);
        }
        transaction.execute(
            "INSERT INTO study_cards (profile_id, card_type, front, back, source_text, game_sha256, dialog_id, created_at, due_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)",
            params![card.profile_id, card.card_type, card.front.trim(), card.back.trim(), card.source_text, card.game_sha256, card.dialog_id, card.created_at],
        )?;
        let id = transaction.last_insert_rowid();
        transaction.commit()?;
        Ok(id)
    }

    pub fn import_study_cards(&self, cards: &[StudyCardInput]) -> Result<usize, StorageError> {
        if cards.is_empty() || cards.len() > 5_000 {
            return Err(StorageError::InvalidInput(
                "quantidade de cartões importados inválida",
            ));
        }
        let Some(profile_id) = cards.first().map(|card| card.profile_id.as_str()) else {
            return Err(StorageError::InvalidInput("pacote de cartões vazio"));
        };
        if cards.iter().any(|card| {
            card.profile_id != profile_id
                || card.profile_id.is_empty()
                || card.profile_id.len() > 64
                || card.front.trim().is_empty()
                || card.front.chars().count() > 2_000
                || card.back.trim().is_empty()
                || card.back.chars().count() > 4_000
                || card
                    .source_text
                    .as_ref()
                    .is_some_and(|text| text.chars().count() > 20_000)
                || !matches!(
                    card.card_type.as_str(),
                    "word" | "phrase" | "kanji" | "grammar" | "audio"
                )
                || card.game_sha256.is_some()
                || card.dialog_id.is_some()
        }) {
            return Err(StorageError::InvalidInput(
                "cartão importado fora dos limites",
            ));
        }
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let mut inserted = 0;
        for card in cards {
            let exists: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM learner_profiles WHERE id=?1)",
                [&card.profile_id],
                |row| row.get(0),
            )?;
            if !exists {
                return Err(StorageError::InvalidInput(
                    "perfil de importação não encontrado",
                ));
            }
            let duplicate: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM study_cards WHERE profile_id=?1 AND card_type=?2 AND front=?3 AND back=?4 AND COALESCE(source_text,'')=COALESCE(?5,''))",
                params![card.profile_id, card.card_type, card.front.trim(), card.back.trim(), card.source_text],
                |row| row.get(0),
            )?;
            if duplicate {
                continue;
            }
            transaction.execute(
                "INSERT INTO study_cards (profile_id, card_type, front, back, source_text, game_sha256, dialog_id, created_at, due_at) VALUES (?1, ?2, ?3, ?4, ?5, NULL, NULL, ?6, ?6)",
                params![card.profile_id, card.card_type, card.front.trim(), card.back.trim(), card.source_text, card.created_at],
            )?;
            inserted += 1;
        }
        transaction.commit()?;
        Ok(inserted)
    }

    pub fn list_due_study_cards(
        &self,
        profile_id: &str,
        now: i64,
        limit: usize,
    ) -> Result<Vec<StudyCard>, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 {
            return Err(StorageError::InvalidInput("perfil inválido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id, profile_id, card_type, front, back, source_text, game_sha256, dialog_id, due_at, interval_days, repetitions, ease_milli FROM study_cards WHERE profile_id=?1 AND due_at<=?2 ORDER BY due_at, id LIMIT ?3",
        )?;
        let rows = statement.query_map(
            params![
                profile_id,
                now,
                i64::try_from(limit.clamp(1, 200)).unwrap_or(200)
            ],
            |row| {
                Ok(StudyCard {
                    id: row.get(0)?,
                    profile_id: row.get(1)?,
                    card_type: row.get(2)?,
                    front: row.get(3)?,
                    back: row.get(4)?,
                    source_text: row.get(5)?,
                    game_sha256: row.get(6)?,
                    dialog_id: row.get(7)?,
                    due_at: row.get(8)?,
                    interval_days: row.get(9)?,
                    repetitions: row.get(10)?,
                    ease_milli: row.get(11)?,
                    algorithm_version: "kotobaboy-sm2-4grade-v1".into(),
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn list_study_cards(
        &self,
        profile_id: &str,
        limit: usize,
    ) -> Result<Vec<StudyCard>, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 {
            return Err(StorageError::InvalidInput("perfil inválido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id, profile_id, card_type, front, back, source_text, game_sha256, dialog_id, due_at, interval_days, repetitions, ease_milli FROM study_cards WHERE profile_id=?1 ORDER BY created_at, id LIMIT ?2",
        )?;
        let rows = statement.query_map(
            params![
                profile_id,
                i64::try_from(limit.clamp(1, 5_000)).unwrap_or(5_000)
            ],
            |row| {
                Ok(StudyCard {
                    id: row.get(0)?,
                    profile_id: row.get(1)?,
                    card_type: row.get(2)?,
                    front: row.get(3)?,
                    back: row.get(4)?,
                    source_text: row.get(5)?,
                    game_sha256: row.get(6)?,
                    dialog_id: row.get(7)?,
                    due_at: row.get(8)?,
                    interval_days: row.get(9)?,
                    repetitions: row.get(10)?,
                    ease_milli: row.get(11)?,
                    algorithm_version: "kotobaboy-sm2-4grade-v1".into(),
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn list_corrected_study_sources(
        &self,
        limit: usize,
    ) -> Result<Vec<StudyCorrectedSource>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id, game_sha256, corrected_text, captured_at FROM dialogs WHERE correction_confirmed=1 AND corrected_text IS NOT NULL AND trim(corrected_text)!='' AND length(corrected_text)<=20000 ORDER BY captured_at DESC, id DESC LIMIT ?1",
        )?;
        let rows =
            statement.query_map([i64::try_from(limit.clamp(1, 100)).unwrap_or(100)], |row| {
                Ok(StudyCorrectedSource {
                    dialog_id: row.get(0)?,
                    game_sha256: row.get(1)?,
                    corrected_text: row.get(2)?,
                    captured_at: row.get(3)?,
                })
            })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn record_study_attempt(&self, attempt: &StudyAttemptInput) -> Result<bool, StorageError> {
        validate_study_attempt(attempt)?;
        let dimension = match attempt.objective.as_str() {
            "kanji-reading" | "audio-listening" => KnowledgeDimension::Reading,
            "vocabulary-meaning" => KnowledgeDimension::Meaning,
            _ => KnowledgeDimension::SentenceUse,
        };
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let existing: Option<StudyAttempt> = transaction
            .query_row(
                "SELECT event_id, profile_id, objective, answer, correct, exercise_snapshot, rubric_snapshot, item_type, lemma, reading, game_sha256, dialog_id, occurred_at FROM study_attempts WHERE event_id=?1",
                [&attempt.event_id],
                |row| {
                    let reading: String = row.get(9)?;
                    Ok(StudyAttempt {
                        event_id: row.get(0)?,
                        profile_id: row.get(1)?,
                        objective: row.get(2)?,
                        answer: row.get(3)?,
                        correct: row.get(4)?,
                        exercise_snapshot: row.get(5)?,
                        rubric_snapshot: row.get(6)?,
                        item: LearningItemKey {
                            item_type: row.get(7)?,
                            lemma: row.get(8)?,
                            reading: (!reading.is_empty()).then_some(reading),
                            sense_key: None,
                        },
                        game_sha256: row.get(10)?,
                        dialog_id: row.get(11)?,
                        occurred_at: row.get(12)?,
                    })
                },
            )
            .optional()?;
        if let Some(existing) = existing {
            let candidate = StudyAttempt {
                event_id: attempt.event_id.clone(),
                profile_id: attempt.profile_id.clone(),
                objective: attempt.objective.clone(),
                answer: attempt.answer.clone(),
                correct: attempt.correct,
                exercise_snapshot: attempt.exercise_snapshot.clone(),
                rubric_snapshot: attempt.rubric_snapshot.clone(),
                item: LearningItemKey {
                    item_type: attempt.item.item_type.clone(),
                    lemma: attempt.item.lemma.clone(),
                    reading: attempt.item.reading.clone(),
                    sense_key: None,
                },
                game_sha256: attempt.game_sha256.clone(),
                dialog_id: Some(attempt.dialog_id),
                occurred_at: attempt.occurred_at,
            };
            if existing != candidate {
                return Err(StorageError::InvalidInput(
                    "identificador de tentativa reutilizado com outros dados",
                ));
            }
            transaction.commit()?;
            return Ok(false);
        }

        let source_valid: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2 AND correction_confirmed=1 AND corrected_text=?3)",
            params![attempt.dialog_id, attempt.game_sha256, attempt.source_text],
            |row| row.get(0),
        )?;
        if !source_valid {
            return Err(StorageError::InvalidInput(
                "tentativa exige uma frase corrigida confirmada da captura indicada",
            ));
        }
        if attempt.objective == "vocabulary-meaning" {
            let exercise: serde_json::Value = serde_json::from_str(&attempt.exercise_snapshot)
                .map_err(|_| StorageError::InvalidInput("snapshot do exercicio invalido"))?;
            let glossary = &exercise["vocabularyGlossary"];
            let entry_id = glossary["id"]
                .as_i64()
                .ok_or(StorageError::InvalidInput("id do glossario ausente"))?;
            let saved: Option<(Option<String>, String, String, String, i64)> = transaction
                .query_row(
                    "SELECT game_sha256, source_term, preferred_translation, aliases, exclude_from_review FROM glossary_entries WHERE id=?1",
                    [entry_id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?)),
                )
                .optional()?;
            let (scope, term, preferred, aliases_json, excluded) = saved.ok_or(
                StorageError::InvalidInput("entrada do glossario nao existe mais"),
            )?;
            let aliases: Vec<String> = serde_json::from_str(&aliases_json)
                .map_err(|_| StorageError::InvalidInput("aliases salvos invalidos"))?;
            let snapshot_aliases: Vec<String> = serde_json::from_value(glossary["aliases"].clone())
                .map_err(|_| StorageError::InvalidInput("snapshot de aliases invalido"))?;
            let normalized_aliases = aliases
                .into_iter()
                .map(|alias| alias.trim().to_owned())
                .collect::<Vec<_>>();
            if scope != glossary["gameSha256"].as_str().map(str::to_owned)
                || term != glossary["sourceTerm"].as_str().unwrap_or_default()
                || preferred.trim()
                    != glossary["preferredTranslation"]
                        .as_str()
                        .unwrap_or_default()
                || normalized_aliases != snapshot_aliases
                || excluded != 0
            {
                return Err(StorageError::InvalidInput(
                    "glossario alterado desde a geracao do exercicio",
                ));
            }
        }
        transaction.execute(
            "INSERT INTO learning_items (profile_id, item_type, lemma, reading, sense_key) VALUES (?1, ?2, ?3, ?4, '') ON CONFLICT(profile_id, item_type, lemma, reading, sense_key) DO NOTHING",
            params![attempt.profile_id, attempt.item.item_type, attempt.item.lemma, attempt.item.reading.as_deref().unwrap_or("")],
        )?;
        let item_id: i64 = transaction.query_row(
            "SELECT id FROM learning_items WHERE profile_id=?1 AND item_type=?2 AND lemma=?3 AND reading=?4 AND sense_key=''",
            params![attempt.profile_id, attempt.item.item_type, attempt.item.lemma, attempt.item.reading.as_deref().unwrap_or("")],
            |row| row.get(0),
        )?;
        let inserted = transaction.execute(
            "INSERT OR IGNORE INTO learning_events (event_id, profile_id, item_id, dimension, event_type, correct, game_sha256, dialog_id, occurred_at) VALUES (?1, ?2, ?3, ?4, 'answer', ?5, ?6, ?7, ?8)",
            params![attempt.event_id, attempt.profile_id, item_id, dimension_name(dimension), i64::from(attempt.correct), attempt.game_sha256, attempt.dialog_id, attempt.occurred_at],
        )?;
        if inserted != 1 {
            return Err(StorageError::InvalidInput(
                "identificador de tentativa já pertence a outra evidência",
            ));
        }
        transaction.execute(
            "INSERT INTO study_attempts (event_id, profile_id, objective, answer, correct, exercise_snapshot, rubric_snapshot, item_type, lemma, reading, game_sha256, dialog_id, occurred_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![attempt.event_id, attempt.profile_id, attempt.objective, attempt.answer, i64::from(attempt.correct), attempt.exercise_snapshot, attempt.rubric_snapshot, attempt.item.item_type, attempt.item.lemma, attempt.item.reading.as_deref().unwrap_or(""), attempt.game_sha256, attempt.dialog_id, attempt.occurred_at],
        )?;
        transaction.commit()?;
        Ok(true)
    }

    pub fn save_kanji_handwriting_attempt(
        &self,
        attempt: &KanjiHandwritingAttemptInput,
    ) -> Result<i64, StorageError> {
        validate_kanji_handwriting_attempt(attempt)?;
        let strokes_json = serde_json::to_string(&attempt.strokes)
            .map_err(|_| StorageError::InvalidInput("desenho de kanji invalido"))?;
        if strokes_json.len() > 3_000_000 {
            return Err(StorageError::InvalidInput(
                "snapshot de escrita excede o limite",
            ));
        }
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "INSERT INTO kanji_handwriting_attempts (profile_id,literal,dataset_release,strokes_json,feedback_status,created_at) VALUES (?1,?2,?3,?4,?5,?6)",
            params![attempt.profile_id, attempt.literal, attempt.dataset_release, strokes_json, attempt.feedback_status, attempt.created_at],
        )?;
        let attempt_id = transaction.last_insert_rowid();
        let event_id = format!("handwriting-{attempt_id}");
        transaction.execute(
            "INSERT INTO learning_items(profile_id,item_type,lemma,reading,sense_key) VALUES(?1,'kanji',?2,'','') ON CONFLICT(profile_id,item_type,lemma,reading,sense_key) DO NOTHING",
            params![attempt.profile_id, attempt.literal],
        )?;
        let item_id: i64 = transaction.query_row(
            "SELECT id FROM learning_items WHERE profile_id=?1 AND item_type='kanji' AND lemma=?2 AND reading='' AND sense_key=''",
            params![attempt.profile_id, attempt.literal],
            |row| row.get(0),
        )?;
        transaction.execute(
            "INSERT INTO learning_events(event_id,profile_id,item_id,dimension,event_type,correct,game_sha256,dialog_id,occurred_at) VALUES(?1,?2,?3,'writing','exposure',NULL,NULL,NULL,?4)",
            params![event_id, attempt.profile_id, item_id, attempt.created_at],
        )?;
        transaction.commit()?;
        Ok(attempt_id)
    }

    pub fn list_kanji_handwriting_attempts(
        &self,
        profile_id: &str,
        literal: &str,
        limit: usize,
    ) -> Result<Vec<KanjiHandwritingAttempt>, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 || !is_single_han(literal) {
            return Err(StorageError::InvalidInput(
                "filtro de tentativas de kanji invalido",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id,profile_id,literal,dataset_release,strokes_json,feedback_status,created_at FROM kanji_handwriting_attempts WHERE profile_id=?1 AND literal=?2 ORDER BY created_at DESC,id DESC LIMIT ?3",
        )?;
        let rows = statement.query_map(
            params![
                profile_id,
                literal,
                i64::try_from(limit.clamp(1, 100)).unwrap_or(100)
            ],
            |row| {
                let strokes_json: String = row.get(4)?;
                let strokes = serde_json::from_str(&strokes_json).map_err(|error| {
                    rusqlite::Error::FromSqlConversionFailure(
                        4,
                        rusqlite::types::Type::Text,
                        Box::new(error),
                    )
                })?;
                Ok(KanjiHandwritingAttempt {
                    id: row.get(0)?,
                    profile_id: row.get(1)?,
                    literal: row.get(2)?,
                    dataset_release: row.get(3)?,
                    strokes,
                    feedback_status: row.get(5)?,
                    created_at: row.get(6)?,
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn delete_kanji_handwriting_attempt(
        &self,
        profile_id: &str,
        attempt_id: i64,
    ) -> Result<bool, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 || attempt_id <= 0 {
            return Err(StorageError::InvalidInput(
                "identificador de tentativa de kanji invalido",
            ));
        }
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let exists: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM kanji_handwriting_attempts WHERE id=?1 AND profile_id=?2)",
            params![attempt_id, profile_id],
            |row| row.get(0),
        )?;
        if !exists {
            return Ok(false);
        }
        transaction.execute(
            "DELETE FROM learning_events WHERE event_id=?1 AND profile_id=?2",
            params![format!("handwriting-{attempt_id}"), profile_id],
        )?;
        transaction.execute(
            "DELETE FROM kanji_handwriting_attempts WHERE id=?1 AND profile_id=?2",
            params![attempt_id, profile_id],
        )?;
        transaction.commit()?;
        Ok(true)
    }

    pub fn save_reading_capture(&self, capture: &ReadingCaptureInput) -> Result<i64, StorageError> {
        validate_reading_capture(capture)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO reading_captures(profile_id,source_kind,content_hash,display_name,text_snapshot,created_at) VALUES(?1,?2,?3,?4,?5,?6)",
            params![capture.profile_id,capture.source_kind,capture.content_hash,capture.display_name,capture.text_snapshot,capture.created_at],
        )?;
        Ok(connection.last_insert_rowid())
    }

    pub fn list_reading_captures(
        &self,
        profile_id: &str,
        limit: usize,
    ) -> Result<Vec<ReadingCapture>, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 {
            return Err(StorageError::InvalidInput("perfil de leitura invalido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id,profile_id,source_kind,content_hash,display_name,text_snapshot,created_at FROM reading_captures WHERE profile_id=?1 ORDER BY created_at DESC,id DESC LIMIT ?2",
        )?;
        let rows = statement.query_map(
            params![
                profile_id,
                i64::try_from(limit.clamp(1, 100)).unwrap_or(100)
            ],
            |row| {
                Ok(ReadingCapture {
                    id: row.get(0)?,
                    profile_id: row.get(1)?,
                    source_kind: row.get(2)?,
                    content_hash: row.get(3)?,
                    display_name: row.get(4)?,
                    text_snapshot: row.get(5)?,
                    created_at: row.get(6)?,
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn delete_reading_capture(
        &self,
        profile_id: &str,
        capture_id: i64,
    ) -> Result<bool, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 || capture_id <= 0 {
            return Err(StorageError::InvalidInput("captura de leitura invalida"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        Ok(connection.execute(
            "DELETE FROM reading_captures WHERE id=?1 AND profile_id=?2",
            params![capture_id, profile_id],
        )? == 1)
    }

    pub fn save_reading_position(
        &self,
        position: &ReadingPositionInput,
    ) -> Result<(), StorageError> {
        validate_reading_position(position)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO reading_positions(profile_id,edition_hash,page_index,direction,zoom_percent,updated_at) VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(profile_id,edition_hash) DO UPDATE SET page_index=excluded.page_index,direction=excluded.direction,zoom_percent=excluded.zoom_percent,updated_at=excluded.updated_at",
            params![position.profile_id,position.edition_hash,position.page_index,position.direction,position.zoom_percent,position.updated_at],
        )?;
        Ok(())
    }

    pub fn get_reading_position(
        &self,
        profile_id: &str,
        edition_hash: &str,
    ) -> Result<Option<ReadingPosition>, StorageError> {
        if profile_id.is_empty()
            || profile_id.len() > 64
            || !profile_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        {
            return Err(StorageError::InvalidInput("perfil de leitura invalido"));
        }
        validate_game_hash(edition_hash)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection
            .query_row(
                "SELECT profile_id,edition_hash,page_index,direction,zoom_percent,updated_at FROM reading_positions WHERE profile_id=?1 AND edition_hash=?2",
                params![profile_id,edition_hash],
                |row| {
                    Ok(ReadingPosition {
                        profile_id: row.get(0)?,
                        edition_hash: row.get(1)?,
                        page_index: row.get(2)?,
                        direction: row.get(3)?,
                        zoom_percent: row.get(4)?,
                        updated_at: row.get(5)?,
                    })
                },
            )
            .optional()
            .map_err(Into::into)
    }

    pub fn list_study_attempts(
        &self,
        profile_id: &str,
        limit: usize,
    ) -> Result<Vec<StudyAttempt>, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 {
            return Err(StorageError::InvalidInput("perfil inválido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT event_id, profile_id, objective, answer, correct, exercise_snapshot, rubric_snapshot, item_type, lemma, reading, game_sha256, dialog_id, occurred_at FROM study_attempts WHERE profile_id=?1 ORDER BY occurred_at DESC, event_id DESC LIMIT ?2",
        )?;
        let rows = statement.query_map(
            params![
                profile_id,
                i64::try_from(limit.clamp(1, 100)).unwrap_or(100)
            ],
            |row| {
                let reading: String = row.get(9)?;
                Ok(StudyAttempt {
                    event_id: row.get(0)?,
                    profile_id: row.get(1)?,
                    objective: row.get(2)?,
                    answer: row.get(3)?,
                    correct: row.get(4)?,
                    exercise_snapshot: row.get(5)?,
                    rubric_snapshot: row.get(6)?,
                    item: LearningItemKey {
                        item_type: row.get(7)?,
                        lemma: row.get(8)?,
                        reading: (!reading.is_empty()).then_some(reading),
                        sense_key: None,
                    },
                    game_sha256: row.get(10)?,
                    dialog_id: row.get(11)?,
                    occurred_at: row.get(12)?,
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn review_study_card(
        &self,
        profile_id: &str,
        card_id: i64,
        grade: u8,
        reviewed_at: i64,
    ) -> Result<StudySchedule, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 || card_id <= 0 || grade > 3 {
            return Err(StorageError::InvalidInput("avaliação de cartão inválida"));
        }
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let (previous_due, interval_days, repetitions, ease_milli): (i64, u32, u32, u32) =
            transaction.query_row(
                "SELECT due_at, interval_days, repetitions, ease_milli FROM study_cards WHERE id=?1 AND profile_id=?2",
                params![card_id, profile_id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )?;
        let schedule =
            next_study_schedule(interval_days, repetitions, ease_milli, grade, reviewed_at);
        transaction.execute(
            "INSERT INTO study_review_events (card_id, profile_id, grade, previous_due_at, due_at, interval_days, repetitions, ease_milli, algorithm_version, reviewed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![card_id, profile_id, grade, previous_due, schedule.due_at, schedule.interval_days, schedule.repetitions, schedule.ease_milli, schedule.algorithm_version, reviewed_at],
        )?;
        transaction.execute(
            "UPDATE study_cards SET due_at=?1, interval_days=?2, repetitions=?3, ease_milli=?4 WHERE id=?5 AND profile_id=?6",
            params![schedule.due_at, schedule.interval_days, schedule.repetitions, schedule.ease_milli, card_id, profile_id],
        )?;
        transaction.commit()?;
        Ok(schedule)
    }

    pub fn save_vocabulary(
        &self,
        game_sha256: &str,
        surface: &str,
        lemma: Option<&str>,
        reading: Option<&str>,
        source_phrase: &str,
        source_dialog_id: Option<i64>,
    ) -> Result<i64, StorageError> {
        if game_sha256.len() != 64 || surface.is_empty() || surface.chars().count() > 100 {
            return Err(StorageError::InvalidInput("jogo ou palavra invalida"));
        }
        if lemma.is_some_and(|value| value.chars().count() > 100)
            || reading.is_some_and(|value| value.chars().count() > 100)
            || source_phrase.chars().count() > 20_000
        {
            return Err(StorageError::InvalidInput(
                "leitura ou lema excede 100 caracteres",
            ));
        }
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        if let Some(dialog_id) = source_dialog_id {
            let belongs_to_game: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2)",
                params![dialog_id, game_sha256],
                |row| row.get(0),
            )?;
            if !belongs_to_game {
                return Err(StorageError::InvalidInput(
                    "dialogo de origem nao pertence a este jogo",
                ));
            }
        }
        let existing: Option<i64> = transaction
            .query_row(
                "SELECT id FROM vocabulary WHERE game_sha256=?1 AND surface=?2 AND COALESCE(source_dialog_id,0)=COALESCE(?3,0) ORDER BY id LIMIT 1",
                params![game_sha256, surface, source_dialog_id],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(id) = existing {
            transaction.commit()?;
            return Ok(id);
        }
        transaction.execute(
            "INSERT INTO vocabulary(game_sha256,surface,lemma,reading,source_dialog_id,source_phrase,created_at) VALUES(?1,?2,?3,?4,?5,?6,unixepoch())",
            params![game_sha256, surface, lemma, reading, source_dialog_id, source_phrase],
        )?;
        let id = transaction.last_insert_rowid();
        transaction.commit()?;
        Ok(id)
    }

    pub fn list_vocabulary(&self) -> Result<Vec<VocabularyRecord>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT v.id,v.game_sha256,v.surface,v.lemma,v.reading,COALESCE(v.source_phrase,COALESCE(d.corrected_text,d.raw_text)),v.created_at FROM vocabulary v LEFT JOIN dialogs d ON d.id=v.source_dialog_id ORDER BY v.created_at DESC,v.id DESC",
        )?;
        let rows = statement.query_map([], |row| {
            Ok(VocabularyRecord {
                id: row.get(0)?,
                game_sha256: row.get(1)?,
                surface: row.get(2)?,
                lemma: row.get(3)?,
                reading: row.get(4)?,
                source_phrase: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn remove_vocabulary(&self, id: i64) -> Result<bool, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        Ok(connection.execute("DELETE FROM vocabulary WHERE id=?1", [id])? == 1)
    }
}

fn chrono_unix() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn validate_game_hash(hash: &str) -> Result<(), StorageError> {
    if hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(StorageError::InvalidInput("hash de jogo inválido"));
    }
    Ok(())
}

fn validate_reading_capture(capture: &ReadingCaptureInput) -> Result<(), StorageError> {
    validate_game_hash(&capture.content_hash)?;
    if capture.profile_id.is_empty()
        || capture.profile_id.len() > 64
        || !capture
            .profile_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        || !matches!(capture.source_kind.as_str(), "local-text" | "local-image")
        || capture.display_name.trim().is_empty()
        || capture.display_name.chars().count() > 160
        || capture.text_snapshot.trim().is_empty()
        || capture.text_snapshot.encode_utf16().count() > 200_000
        || capture.text_snapshot.len() > 800_000
        || capture.created_at <= 0
    {
        return Err(StorageError::InvalidInput(
            "captura de leitura fora dos limites",
        ));
    }
    Ok(())
}

fn validate_reading_position(position: &ReadingPositionInput) -> Result<(), StorageError> {
    validate_game_hash(&position.edition_hash)?;
    if position.profile_id.is_empty()
        || position.profile_id.len() > 64
        || !position
            .profile_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        || position.page_index >= 50
        || !matches!(position.direction.as_str(), "rtl" | "ltr")
        || !(50..=250).contains(&position.zoom_percent)
        || position.updated_at <= 0
    {
        return Err(StorageError::InvalidInput(
            "posicao de leitura fora dos limites",
        ));
    }
    Ok(())
}

fn validate_glossary_entry(entry: &GlossaryEntry) -> Result<(), StorageError> {
    if let Some(hash) = &entry.game_sha256 {
        validate_game_hash(hash)?;
    }
    if entry.source_term.trim().is_empty()
        || entry.source_term.chars().count() > 64
        || entry.preferred_translation.trim().is_empty()
        || entry.preferred_translation.chars().count() > 128
        || entry
            .reading
            .as_ref()
            .is_some_and(|value| value.chars().count() > 64)
        || entry
            .note
            .as_ref()
            .is_some_and(|value| value.chars().count() > 256)
        || entry.aliases.len() > 16
        || entry
            .aliases
            .iter()
            .any(|value| value.trim().is_empty() || value.chars().count() > 64)
    {
        return Err(StorageError::InvalidInput(
            "entrada do glossário fora dos limites",
        ));
    }
    Ok(())
}

fn unix_timestamp() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| i64::try_from(duration.as_secs()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

fn backup_connection(
    source: &Connection,
    destination: &Path,
    created_at: i64,
) -> Result<(), StorageError> {
    let mut copy = Connection::open(destination)?;
    {
        let backup = rusqlite::backup::Backup::new(source, &mut copy)?;
        backup.run_to_completion(128, Duration::from_millis(20), None)?;
    }
    copy.execute_batch("PRAGMA journal_mode=DELETE;")?;
    let schema_version: i64 = copy.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    copy.execute_batch("CREATE TABLE kotobaboy_backup_manifest (schema_version INTEGER NOT NULL, created_at INTEGER NOT NULL, format_version INTEGER NOT NULL);")?;
    copy.execute(
        "INSERT INTO kotobaboy_backup_manifest VALUES (?1, ?2, 1)",
        params![schema_version, created_at],
    )?;
    validate_database_integrity(&copy)
}

fn rollback_database(path: &Path, destination: &mut Connection) -> Result<(), StorageError> {
    let source = Connection::open_with_flags(
        path,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )?;
    {
        let backup = rusqlite::backup::Backup::new(&source, destination)?;
        backup.run_to_completion(128, Duration::from_millis(20), None)?;
    }
    destination.execute_batch(
        "DROP TABLE kotobaboy_backup_manifest; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;",
    )?;
    migrate(destination)?;
    validate_database_integrity(destination)
}

fn validate_database_integrity(connection: &Connection) -> Result<(), StorageError> {
    let integrity: String = connection.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
    if integrity != "ok" {
        return Err(StorageError::InvalidInput(
            "backup reprovado em PRAGMA integrity_check",
        ));
    }
    let foreign_key_problem: Option<String> = connection
        .query_row("PRAGMA foreign_key_check", [], |row| {
            let table: String = row.get(0)?;
            let row_id: Option<i64> = row.get(1)?;
            Ok(format!("{table}:{row_id:?}"))
        })
        .optional()?;
    if foreign_key_problem.is_some() {
        return Err(StorageError::InvalidInput(
            "backup reprovado em PRAGMA foreign_key_check",
        ));
    }
    Ok(())
}

fn validate_translation_variants(
    context: &str,
    natural_text: &str,
    literal_text: Option<&str>,
    explanation_text: Option<&str>,
) -> Result<(), StorageError> {
    if context.chars().count() > 1_000
        || natural_text.trim().is_empty()
        || natural_text.chars().count() > 4_000
        || literal_text.is_some_and(|text| text.chars().count() > 4_000)
        || explanation_text.is_some_and(|text| text.chars().count() > 4_000)
    {
        return Err(StorageError::InvalidInput(
            "variantes de tradução inválidas ou acima do limite",
        ));
    }
    Ok(())
}
fn migrate(connection: &Connection) -> Result<(), StorageError> {
    let mut version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version > 26 {
        return Err(StorageError::UnsupportedSchema(version));
    }
    if version == 0 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE games (
                sha256 TEXT PRIMARY KEY NOT NULL CHECK(length(sha256)=64),
                path TEXT NOT NULL,
                platform TEXT NOT NULL CHECK(platform IN ('gb','gbc','gba')),
                size_bytes INTEGER NOT NULL CHECK(size_bytes > 0),
                added_at INTEGER NOT NULL,
                last_played_at INTEGER
            );
            CREATE INDEX games_last_played_idx ON games(last_played_at DESC);
            CREATE TABLE dialogs (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE,
                session_id TEXT NOT NULL,
                raw_text TEXT NOT NULL,
                corrected_text TEXT,
                ocr_model TEXT,
                crop_sha256 TEXT,
                captured_at INTEGER NOT NULL
            );
            CREATE TABLE vocabulary (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL,
                surface TEXT NOT NULL,
                lemma TEXT,
                reading TEXT,
                source_dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                created_at INTEGER NOT NULL,
                UNIQUE(game_sha256, surface, source_dialog_id)
            );
            PRAGMA user_version=1;",
        )?;
        transaction.commit()?;
        version = 1;
    }
    if version == 1 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE translations (
                id INTEGER PRIMARY KEY,
                dialog_id INTEGER NOT NULL REFERENCES dialogs(id) ON DELETE CASCADE,
                provider TEXT NOT NULL,
                model TEXT NOT NULL,
                translated_text TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                UNIQUE(dialog_id, provider, model)
            );
            PRAGMA user_version=2;",
        )?;
        transaction.commit()?;
        version = 2;
    }
    if version == 2 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "ALTER TABLE vocabulary ADD COLUMN source_phrase TEXT;
             UPDATE vocabulary SET source_phrase=(SELECT COALESCE(d.corrected_text,d.raw_text) FROM dialogs d WHERE d.id=vocabulary.source_dialog_id)
             WHERE source_dialog_id IS NOT NULL;
             PRAGMA user_version=3;",
        )?;
        transaction.commit()?;
        version = 3;
    }
    if version == 3 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "ALTER TABLE dialogs ADD COLUMN roi_x INTEGER;
             ALTER TABLE dialogs ADD COLUMN roi_y INTEGER;
             ALTER TABLE dialogs ADD COLUMN roi_width INTEGER;
             ALTER TABLE dialogs ADD COLUMN roi_height INTEGER;
             ALTER TABLE dialogs ADD COLUMN frame_width INTEGER;
             ALTER TABLE dialogs ADD COLUMN frame_height INTEGER;
             ALTER TABLE dialogs ADD COLUMN preprocessing TEXT;
             ALTER TABLE dialogs ADD COLUMN ocr_elapsed_ms INTEGER;
             PRAGMA user_version=4;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 4 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "ALTER TABLE translations RENAME TO translations_v4;
             CREATE TABLE translations (
                id INTEGER PRIMARY KEY,
                dialog_id INTEGER NOT NULL REFERENCES dialogs(id) ON DELETE CASCADE,
                provider TEXT NOT NULL,
                model TEXT NOT NULL,
                source_text TEXT NOT NULL,
                context TEXT NOT NULL,
                provider_version TEXT NOT NULL,
                translated_text TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                UNIQUE(dialog_id, source_text, context, provider, model, provider_version)
             );
             INSERT INTO translations (id, dialog_id, provider, model, source_text, context, provider_version, translated_text, created_at)
             SELECT t.id, t.dialog_id, t.provider, t.model, COALESCE(d.corrected_text, d.raw_text), '', 'legacy-v4', t.translated_text, t.created_at
             FROM translations_v4 t JOIN dialogs d ON d.id=t.dialog_id;
             DROP TABLE translations_v4;
             PRAGMA user_version=5;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 5 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE glossary_entries (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE CASCADE,
                source_term TEXT NOT NULL CHECK(length(source_term) BETWEEN 1 AND 64),
                reading TEXT,
                preferred_translation TEXT NOT NULL CHECK(length(preferred_translation) BETWEEN 1 AND 128),
                aliases TEXT NOT NULL DEFAULT '[]',
                note TEXT,
                exclude_from_review INTEGER NOT NULL DEFAULT 0 CHECK(exclude_from_review IN (0,1)),
                updated_at INTEGER NOT NULL
             );
             CREATE UNIQUE INDEX glossary_scope_term_idx ON glossary_entries(COALESCE(game_sha256, ''), source_term);
             PRAGMA user_version=6;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 6 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE knowledge_entities (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE,
                entity_type TEXT NOT NULL CHECK(entity_type IN ('character','place','item','mission','event','term')),
                canonical_name TEXT NOT NULL CHECK(length(canonical_name) BETWEEN 1 AND 100),
                aliases TEXT NOT NULL DEFAULT '[]',
                created_at INTEGER NOT NULL,
                UNIQUE(game_sha256, entity_type, canonical_name)
             );
             CREATE TABLE knowledge_assertions (
                id INTEGER PRIMARY KEY,
                entity_id INTEGER NOT NULL REFERENCES knowledge_entities(id) ON DELETE CASCADE,
                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE,
                session_id TEXT NOT NULL,
                dialog_id INTEGER NOT NULL REFERENCES dialogs(id) ON DELETE CASCADE,
                statement TEXT NOT NULL CHECK(length(statement) BETWEEN 1 AND 1000),
                origin TEXT NOT NULL CHECK(origin IN ('observation','inference','humanConfirmed')),
                created_at INTEGER NOT NULL
             );
             CREATE INDEX knowledge_cursor_idx ON knowledge_assertions(game_sha256, session_id, dialog_id);
             PRAGMA user_version=7;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 7 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE learner_profiles (
                id TEXT PRIMARY KEY NOT NULL CHECK(length(id) BETWEEN 1 AND 64),
                name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
                created_at INTEGER NOT NULL
             );
             CREATE TABLE learning_items (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                item_type TEXT NOT NULL CHECK(item_type IN ('lexeme','kanji','grammar')),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '',
                sense_key TEXT NOT NULL DEFAULT '',
                UNIQUE(profile_id, item_type, lemma, reading, sense_key)
             );
             CREATE TABLE learning_events (
                event_id TEXT PRIMARY KEY NOT NULL,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                item_id INTEGER NOT NULL REFERENCES learning_items(id) ON DELETE CASCADE,
                dimension TEXT NOT NULL CHECK(dimension IN ('recognition','meaning','reading','sentenceUse','retention')),
                event_type TEXT NOT NULL CHECK(event_type IN ('exposure','lookup','reveal','answer','review','selfAssessment')),
                correct INTEGER CHECK(correct IN (0,1) OR correct IS NULL),
                game_sha256 TEXT,
                dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                occurred_at INTEGER NOT NULL,
                CHECK((event_type IN ('answer','review','selfAssessment') AND correct IS NOT NULL) OR (event_type NOT IN ('answer','review','selfAssessment') AND correct IS NULL))
             );
             CREATE INDEX learning_events_projection_idx ON learning_events(profile_id, item_id, dimension, occurred_at, event_id);
             PRAGMA user_version=8;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 8 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_cards (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                card_type TEXT NOT NULL CHECK(card_type IN ('word','phrase','kanji','grammar','audio')),
                front TEXT NOT NULL CHECK(length(front) BETWEEN 1 AND 2000),
                back TEXT NOT NULL CHECK(length(back) BETWEEN 1 AND 4000),
                source_text TEXT CHECK(source_text IS NULL OR length(source_text)<=20000),
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL,
                dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                created_at INTEGER NOT NULL,
                due_at INTEGER NOT NULL,
                interval_days INTEGER NOT NULL DEFAULT 0 CHECK(interval_days>=0),
                repetitions INTEGER NOT NULL DEFAULT 0 CHECK(repetitions>=0),
                ease_milli INTEGER NOT NULL DEFAULT 2500 CHECK(ease_milli BETWEEN 1300 AND 2800),
                algorithm_version TEXT NOT NULL DEFAULT 'kotobaboy-sm2-4grade-v1'
             );
             CREATE INDEX study_cards_due_idx ON study_cards(profile_id, due_at, id);
             CREATE TABLE study_review_events (
                id INTEGER PRIMARY KEY,
                card_id INTEGER NOT NULL REFERENCES study_cards(id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                grade INTEGER NOT NULL CHECK(grade BETWEEN 0 AND 3),
                previous_due_at INTEGER NOT NULL,
                due_at INTEGER NOT NULL,
                interval_days INTEGER NOT NULL,
                repetitions INTEGER NOT NULL,
                ease_milli INTEGER NOT NULL,
                algorithm_version TEXT NOT NULL,
                reviewed_at INTEGER NOT NULL
             );
             CREATE INDEX study_review_history_idx ON study_review_events(profile_id, card_id, reviewed_at, id);
             PRAGMA user_version=9;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 9 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE personal_notes (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL,
                session_id TEXT,
                dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
                note TEXT NOT NULL CHECK(length(note) BETWEEN 1 AND 5000),
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
             );
             CREATE INDEX personal_notes_context_idx ON personal_notes(profile_id, game_sha256, session_id, dialog_id, updated_at DESC);
             CREATE TABLE context_bookmarks (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL,
                session_id TEXT,
                dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
                context_text TEXT NOT NULL CHECK(length(context_text) BETWEEN 1 AND 20000),
                created_at INTEGER NOT NULL
             );
             CREATE INDEX context_bookmarks_context_idx ON context_bookmarks(profile_id, game_sha256, session_id, dialog_id, created_at DESC);
             PRAGMA user_version=10;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 10 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_goals (
                profile_id TEXT PRIMARY KEY NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                daily_review_target INTEGER NOT NULL CHECK(daily_review_target BETWEEN 1 AND 500),
                updated_at INTEGER NOT NULL
             );
             PRAGMA user_version=11;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 11 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "ALTER TABLE dialogs ADD COLUMN correction_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(correction_confirmed IN (0,1));
             CREATE INDEX dialogs_corrected_study_idx ON dialogs(correction_confirmed, captured_at DESC, id DESC);
             PRAGMA user_version=12;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 12 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_attempts (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=13;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 13 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_attempts_v13 (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             INSERT INTO study_attempts_v13 SELECT * FROM study_attempts;
             DROP TABLE study_attempts;
             ALTER TABLE study_attempts_v13 RENAME TO study_attempts;
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=14;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 14 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_attempts_v14 (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening','sentence-builder')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             INSERT INTO study_attempts_v14 SELECT * FROM study_attempts;
             DROP TABLE study_attempts;
             ALTER TABLE study_attempts_v14 RENAME TO study_attempts;
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=15;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 15 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_attempts_v15 (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening','sentence-builder','vocabulary-meaning')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             INSERT INTO study_attempts_v15 SELECT * FROM study_attempts;
             DROP TABLE study_attempts;
             ALTER TABLE study_attempts_v15 RENAME TO study_attempts;
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=16;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 16 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE kanji_handwriting_attempts (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                literal TEXT NOT NULL CHECK(length(literal) BETWEEN 1 AND 4),
                dataset_release TEXT NOT NULL CHECK(length(dataset_release) BETWEEN 1 AND 64),
                strokes_json TEXT NOT NULL CHECK(length(strokes_json)<=3000000),
                feedback_status TEXT NOT NULL CHECK(feedback_status IN ('unknown','incomplete','approximate-match','needs-practice')),
                created_at INTEGER NOT NULL CHECK(created_at>0)
             );
             CREATE INDEX kanji_handwriting_attempt_profile_idx ON kanji_handwriting_attempts(profile_id,literal,created_at DESC,id DESC);
             PRAGMA user_version=17;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 17 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE reading_captures (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                source_kind TEXT NOT NULL CHECK(source_kind IN ('local-text','local-image')),
                content_hash TEXT NOT NULL CHECK(length(content_hash)=64),
                display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 160),
                text_snapshot TEXT NOT NULL CHECK(length(text_snapshot) BETWEEN 1 AND 800000),
                created_at INTEGER NOT NULL CHECK(created_at>0)
             );
             CREATE INDEX reading_capture_profile_idx ON reading_captures(profile_id,created_at DESC,id DESC);
             PRAGMA user_version=18;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 18 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE reading_positions (
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                edition_hash TEXT NOT NULL CHECK(length(edition_hash)=64),
                page_index INTEGER NOT NULL CHECK(page_index BETWEEN 0 AND 49),
                direction TEXT NOT NULL CHECK(direction IN ('rtl','ltr')),
                zoom_percent INTEGER NOT NULL CHECK(zoom_percent BETWEEN 50 AND 250),
                updated_at INTEGER NOT NULL CHECK(updated_at>0),
                PRIMARY KEY(profile_id,edition_hash)
             );
             PRAGMA user_version=19;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 19 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE translation_revisions (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE CHECK(length(game_sha256)=64),
                source_text TEXT NOT NULL CHECK(length(source_text) BETWEEN 1 AND 20000),
                context TEXT NOT NULL CHECK(length(context)<=1000),
                natural_text TEXT NOT NULL CHECK(length(natural_text) BETWEEN 1 AND 4000),
                literal_text TEXT CHECK(literal_text IS NULL OR length(literal_text)<=4000),
                explanation_text TEXT CHECK(explanation_text IS NULL OR length(explanation_text)<=4000),
                restored_from_id INTEGER REFERENCES translation_revisions(id) ON DELETE SET NULL,
                reviewed_at INTEGER NOT NULL CHECK(reviewed_at>0)
             );
             CREATE INDEX translation_revision_lookup_idx ON translation_revisions(game_sha256,source_text,context,id DESC);
             PRAGMA user_version=20;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 20 {
        let transaction = connection.unchecked_transaction()?;
        let has_assertions: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge_assertions')",
            [],
            |row| row.get(0),
        )?;
        let has_deleted_at = if has_assertions {
            let mut columns = transaction.prepare("PRAGMA table_info(knowledge_assertions)")?;
            let names = columns
                .query_map([], |row| row.get::<_, String>(1))?
                .collect::<Result<Vec<_>, _>>()?;
            names.iter().any(|name| name == "deleted_at")
        } else {
            false
        };
        if has_assertions && !has_deleted_at {
            transaction
                .execute_batch("ALTER TABLE knowledge_assertions ADD COLUMN deleted_at INTEGER;")?;
        }
        transaction.execute_batch(
            "CREATE TABLE IF NOT EXISTS knowledge_assertion_revisions (
                id INTEGER PRIMARY KEY,
                assertion_id INTEGER NOT NULL REFERENCES knowledge_assertions(id) ON DELETE CASCADE,
                statement TEXT NOT NULL CHECK(length(statement) BETWEEN 1 AND 1000),
                origin TEXT NOT NULL CHECK(origin IN ('observation','inference','humanConfirmed')),
                created_at INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS knowledge_assertion_revision_idx ON knowledge_assertion_revisions(assertion_id,id DESC);
             PRAGMA user_version=21;",
        )?;
        if has_assertions {
            transaction.execute_batch("CREATE INDEX IF NOT EXISTS knowledge_active_cursor_idx ON knowledge_assertions(game_sha256,session_id,dialog_id) WHERE deleted_at IS NULL;")?;
        }
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 21 {
        let transaction = connection.unchecked_transaction()?;
        let has_events: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='learning_events')",
            [],
            |row| row.get(0),
        )?;
        let event_columns = if has_events {
            let mut columns = transaction.prepare("PRAGMA table_info(learning_events)")?;
            columns
                .query_map([], |row| row.get::<_, String>(1))?
                .collect::<Result<Vec<_>, _>>()?
        } else {
            Vec::new()
        };
        let has_excluded_at = event_columns.iter().any(|name| name == "excluded_at");
        if has_events && !has_excluded_at {
            transaction
                .execute_batch("ALTER TABLE learning_events ADD COLUMN excluded_at INTEGER;")?;
        }
        let can_index_projection = ["profile_id", "item_id", "dimension", "occurred_at"]
            .iter()
            .all(|column| event_columns.iter().any(|name| name == column));
        if can_index_projection {
            transaction.execute_batch("CREATE INDEX IF NOT EXISTS learning_events_active_projection_idx ON learning_events(profile_id,item_id,dimension,occurred_at) WHERE excluded_at IS NULL;")?;
        }
        transaction.execute_batch("PRAGMA user_version=22;")?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 22 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE speaker_profiles (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE,
                entity_id INTEGER NOT NULL UNIQUE REFERENCES knowledge_entities(id) ON DELETE CASCADE,
                pronouns TEXT CHECK(pronouns IS NULL OR length(pronouns)<=240),
                honorifics TEXT CHECK(honorifics IS NULL OR length(honorifics)<=240),
                formality TEXT CHECK(formality IS NULL OR length(formality)<=240),
                contractions TEXT CHECK(contractions IS NULL OR length(contractions)<=240),
                dialect TEXT CHECK(dialect IS NULL OR length(dialect)<=240),
                recurring_expressions TEXT NOT NULL DEFAULT '[]' CHECK(length(recurring_expressions)<=8192),
                updated_at INTEGER NOT NULL CHECK(updated_at>0),
                UNIQUE(game_sha256,entity_id)
             );
             CREATE TABLE dialog_speaker_assignments (
                dialog_id INTEGER PRIMARY KEY REFERENCES dialogs(id) ON DELETE CASCADE,
                speaker_profile_id INTEGER NOT NULL REFERENCES speaker_profiles(id) ON DELETE CASCADE,
                assigned_at INTEGER NOT NULL CHECK(assigned_at>0)
             );
             CREATE INDEX speaker_assignment_profile_idx ON dialog_speaker_assignments(speaker_profile_id,dialog_id);
             CREATE TRIGGER speaker_assignment_same_game_insert BEFORE INSERT ON dialog_speaker_assignments
             WHEN (SELECT game_sha256 FROM dialogs WHERE id=NEW.dialog_id) != (SELECT game_sha256 FROM speaker_profiles WHERE id=NEW.speaker_profile_id)
             BEGIN SELECT RAISE(ABORT,'speaker assignment must stay within one game'); END;
             CREATE TRIGGER speaker_assignment_same_game_update BEFORE UPDATE ON dialog_speaker_assignments
             WHEN (SELECT game_sha256 FROM dialogs WHERE id=NEW.dialog_id) != (SELECT game_sha256 FROM speaker_profiles WHERE id=NEW.speaker_profile_id)
             BEGIN SELECT RAISE(ABORT,'speaker assignment must stay within one game'); END;
             PRAGMA user_version=23;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 23 {
        let has_events: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='learning_events')",
            [],
            |row| row.get(0),
        )?;
        let event_columns = if has_events {
            let mut columns = connection.prepare("PRAGMA table_info(learning_events)")?;
            columns
                .query_map([], |row| row.get::<_, String>(1))?
                .collect::<Result<Vec<_>, _>>()?
        } else {
            Vec::new()
        };
        let has_game_hash_column: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('dialogs') WHERE name='game_sha256')",
            [],
            |row| row.get(0),
        )?;
        let can_rebuild_events = has_game_hash_column
            && [
                "event_id",
                "profile_id",
                "item_id",
                "dimension",
                "event_type",
                "correct",
                "game_sha256",
                "dialog_id",
                "occurred_at",
                "excluded_at",
            ]
            .iter()
            .all(|column| event_columns.iter().any(|name| name == column));
        if has_events && can_rebuild_events {
            let has_attempts: bool = connection.query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='study_attempts')",
                [],
                |row| row.get(0),
            )?;
            connection.execute_batch("PRAGMA foreign_keys=OFF;")?;
            let migration = (|| {
                let transaction = connection.unchecked_transaction()?;
                transaction.execute_batch(
                    "DROP INDEX IF EXISTS learning_events_projection_idx;
                     DROP INDEX IF EXISTS learning_events_active_projection_idx;",
                )?;
                if has_attempts {
                    transaction.execute_batch("DROP INDEX IF EXISTS study_attempt_history_idx;")?;
                    transaction.execute_batch(
                        "ALTER TABLE study_attempts RENAME TO study_attempts_v23;",
                    )?;
                }
                transaction.execute_batch(
                    "ALTER TABLE learning_events RENAME TO learning_events_v23;
                     CREATE TABLE learning_events (
                        event_id TEXT PRIMARY KEY NOT NULL,
                        profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                        item_id INTEGER NOT NULL REFERENCES learning_items(id) ON DELETE CASCADE,
                        dimension TEXT NOT NULL CHECK(dimension IN ('recognition','meaning','reading','sentenceUse','retention','writing')),
                        event_type TEXT NOT NULL CHECK(event_type IN ('exposure','lookup','reveal','answer','review','selfAssessment')),
                        correct INTEGER CHECK(correct IN (0,1) OR correct IS NULL),
                        game_sha256 TEXT,
                        dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                        occurred_at INTEGER NOT NULL,
                        excluded_at INTEGER,
                        CHECK((event_type IN ('answer','review','selfAssessment') AND correct IS NOT NULL) OR (event_type NOT IN ('answer','review','selfAssessment') AND correct IS NULL))
                     );
                     INSERT INTO learning_events SELECT event_id,profile_id,item_id,dimension,event_type,correct,game_sha256,dialog_id,occurred_at,excluded_at FROM learning_events_v23;
                     CREATE INDEX learning_events_projection_idx ON learning_events(profile_id,item_id,dimension,occurred_at,event_id);
                     CREATE INDEX learning_events_active_projection_idx ON learning_events(profile_id,item_id,dimension,occurred_at) WHERE excluded_at IS NULL;",
                )?;
                if has_attempts {
                    transaction.execute_batch(
                        "CREATE TABLE study_attempts (
                            event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                            profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                            objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening','sentence-builder','vocabulary-meaning')),
                            answer TEXT NOT NULL CHECK(length(answer)<=2000),
                            correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                            exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                            rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                            item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                            lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                            reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                            game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                            dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                            occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
                         );
                         INSERT INTO study_attempts SELECT * FROM study_attempts_v23;
                         CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id,occurred_at DESC,event_id DESC);
                         DROP TABLE study_attempts_v23;",
                    )?;
                }
                transaction.execute_batch(
                    "DROP TABLE learning_events_v23;
                     PRAGMA user_version=24;",
                )?;
                transaction.commit()
            })();
            let foreign_keys = connection.execute_batch("PRAGMA foreign_keys=ON;");
            migration?;
            foreign_keys?;
            let foreign_key_problem: Option<String> = connection
                .query_row("PRAGMA foreign_key_check", [], |row| {
                    let table: String = row.get(0)?;
                    let row_id: Option<i64> = row.get(1)?;
                    Ok(format!("{table}:{row_id:?}"))
                })
                .optional()?;
            if foreign_key_problem.is_some() {
                return Err(StorageError::InvalidInput(
                    "migração de evidências de escrita violou chaves estrangeiras",
                ));
            }
        } else if version < 24 {
            connection.execute_batch("PRAGMA user_version=24;")?;
        }
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 25 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE IF NOT EXISTS adventure_sessions (
                session_id TEXT PRIMARY KEY NOT NULL CHECK(length(session_id) BETWEEN 1 AND 128),
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL CHECK(game_sha256 IS NULL OR length(game_sha256)=64),
                started_at INTEGER NOT NULL,
                ended_at INTEGER,
                end_reason TEXT CHECK(end_reason IS NULL OR end_reason IN ('ROM trocada','app-closed')),
                CHECK((ended_at IS NULL AND end_reason IS NULL) OR (ended_at IS NOT NULL AND end_reason IS NOT NULL AND ended_at>=started_at))
             );
             CREATE INDEX IF NOT EXISTS adventure_sessions_game_started_idx ON adventure_sessions(game_sha256,started_at DESC,session_id);
             PRAGMA user_version=25;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 26 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE IF NOT EXISTS emulator_timeline_events (
                event_id TEXT PRIMARY KEY NOT NULL CHECK(length(event_id) BETWEEN 1 AND 128),
                event_type TEXT NOT NULL CHECK(event_type IN ('screenshot','saveState','rewind')),
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL CHECK(game_sha256 IS NULL OR length(game_sha256)=64),
                session_id TEXT NOT NULL CHECK(length(session_id) BETWEEN 1 AND 128),
                title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
                detail TEXT NOT NULL CHECK(length(detail)<=500),
                occurred_at INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS emulator_timeline_events_game_time_idx ON emulator_timeline_events(game_sha256,occurred_at DESC,event_id DESC);
             PRAGMA user_version=26;",
        )?;
        transaction.commit()?;
    }
    Ok(())
}

fn next_study_schedule(
    interval_days: u32,
    repetitions: u32,
    ease_milli: u32,
    grade: u8,
    reviewed_at: i64,
) -> StudySchedule {
    let ease = match grade {
        0 => ease_milli.saturating_sub(200).max(1300),
        1 => ease_milli.saturating_sub(150).max(1300),
        2 => ease_milli,
        _ => ease_milli.saturating_add(150).min(2800),
    };
    let (next_interval, next_repetitions, due_at) = match grade {
        0 => (0, 0, reviewed_at.saturating_add(10 * 60)),
        1 => {
            let days = if repetitions == 0 {
                1
            } else {
                ((interval_days as f64) * 1.2).ceil() as u32
            };
            (
                days.max(1),
                repetitions.saturating_add(1),
                reviewed_at.saturating_add(i64::from(days.max(1)) * 86_400),
            )
        }
        2 => {
            let days = match repetitions {
                0 => 1,
                1 => 3,
                _ => (((interval_days.max(1) as f64) * f64::from(ease) / 1000.0).ceil() as u32)
                    .max(interval_days + 1),
            };
            (
                days,
                repetitions.saturating_add(1),
                reviewed_at.saturating_add(i64::from(days) * 86_400),
            )
        }
        _ => {
            let days = if repetitions == 0 {
                2
            } else {
                (((interval_days.max(1) as f64) * f64::from(ease) / 1000.0 * 1.3).ceil() as u32)
                    .max(interval_days + 1)
            };
            (
                days,
                repetitions.saturating_add(1),
                reviewed_at.saturating_add(i64::from(days) * 86_400),
            )
        }
    };
    StudySchedule {
        due_at,
        interval_days: next_interval,
        repetitions: next_repetitions,
        ease_milli: ease,
        algorithm_version: "kotobaboy-sm2-4grade-v1".into(),
    }
}

fn bounded_count(value: i64) -> u32 {
    u32::try_from(value.max(0)).unwrap_or(u32::MAX)
}

fn dimension_name(dimension: KnowledgeDimension) -> &'static str {
    match dimension {
        KnowledgeDimension::Recognition => "recognition",
        KnowledgeDimension::Meaning => "meaning",
        KnowledgeDimension::Reading => "reading",
        KnowledgeDimension::SentenceUse => "sentenceUse",
        KnowledgeDimension::Retention => "retention",
        KnowledgeDimension::Writing => "writing",
    }
}

fn parse_knowledge_dimension(value: &str) -> Option<KnowledgeDimension> {
    match value {
        "recognition" => Some(KnowledgeDimension::Recognition),
        "meaning" => Some(KnowledgeDimension::Meaning),
        "reading" => Some(KnowledgeDimension::Reading),
        "sentenceUse" => Some(KnowledgeDimension::SentenceUse),
        "retention" => Some(KnowledgeDimension::Retention),
        "writing" => Some(KnowledgeDimension::Writing),
        _ => None,
    }
}

fn validate_learning_evidence(evidence: &LearningEvidence) -> Result<(), StorageError> {
    if evidence.event_id.is_empty()
        || evidence.event_id.len() > 128
        || !evidence
            .event_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        || evidence.profile_id.is_empty()
        || evidence.profile_id.len() > 64
        || !evidence
            .profile_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        || !matches!(
            evidence.item.item_type.as_str(),
            "lexeme" | "kanji" | "grammar"
        )
        || evidence.item.lemma.trim().is_empty()
        || evidence.item.lemma.chars().count() > 100
        || evidence
            .item
            .reading
            .as_ref()
            .is_some_and(|value| value.chars().count() > 100)
        || evidence
            .item
            .sense_key
            .as_ref()
            .is_some_and(|value| value.chars().count() > 100)
        || !matches!(
            evidence.event_type.as_str(),
            "exposure" | "lookup" | "reveal" | "answer" | "review" | "selfAssessment"
        )
        || (matches!(
            evidence.event_type.as_str(),
            "answer" | "review" | "selfAssessment"
        ) != evidence.correct.is_some())
        || evidence.occurred_at <= 0
    {
        return Err(StorageError::InvalidInput(
            "evidência de aprendizagem fora dos limites",
        ));
    }
    if let Some(hash) = &evidence.game_sha256 {
        validate_game_hash(hash)?;
    }
    if evidence.dialog_id.is_some() && evidence.game_sha256.is_none() {
        return Err(StorageError::InvalidInput(
            "captura de origem exige hash do jogo",
        ));
    }
    Ok(())
}

fn is_single_han(literal: &str) -> bool {
    let mut characters = literal.chars();
    matches!(characters.next(), Some(character) if is_han_codepoint(character as u32))
        && characters.next().is_none()
}

fn is_han_codepoint(codepoint: u32) -> bool {
    matches!(
        codepoint,
        0x3400..=0x4dbf
            | 0x4e00..=0x9fff
            | 0xf900..=0xfaff
            | 0x20000..=0x2a6df
            | 0x2a700..=0x2b73f
            | 0x2b740..=0x2b81f
            | 0x2b820..=0x2ceaf
            | 0x2ceb0..=0x2ebef
            | 0x30000..=0x3134f
            | 0x31350..=0x323af
    )
}

fn validate_kanji_handwriting_attempt(
    attempt: &KanjiHandwritingAttemptInput,
) -> Result<(), StorageError> {
    if attempt.profile_id.is_empty()
        || attempt.profile_id.len() > 64
        || !attempt
            .profile_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        || !is_single_han(&attempt.literal)
        || attempt.dataset_release.is_empty()
        || attempt.dataset_release.len() > 64
        || attempt.strokes.is_empty()
        || attempt.strokes.len() > 500
        || !matches!(
            attempt.feedback_status.as_str(),
            "unknown" | "incomplete" | "approximate-match" | "needs-practice"
        )
        || attempt.created_at <= 0
    {
        return Err(StorageError::InvalidInput(
            "tentativa de escrita de kanji fora dos limites",
        ));
    }
    let mut total_points = 0_usize;
    for stroke in &attempt.strokes {
        if stroke.len() < 2 {
            return Err(StorageError::InvalidInput(
                "cada traco precisa conter ao menos dois pontos",
            ));
        }
        total_points = total_points.saturating_add(stroke.len());
        if total_points > 50_000
            || stroke.iter().any(|point| {
                !point.x.is_finite()
                    || !point.y.is_finite()
                    || !(0.0..=1.0).contains(&point.x)
                    || !(0.0..=1.0).contains(&point.y)
            })
        {
            return Err(StorageError::InvalidInput(
                "coordenadas de escrita de kanji fora dos limites",
            ));
        }
    }
    Ok(())
}

fn validate_study_attempt(attempt: &StudyAttemptInput) -> Result<(), StorageError> {
    if attempt.event_id.is_empty()
        || attempt.event_id.len() > 128
        || !attempt
            .event_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        || attempt.profile_id.is_empty()
        || attempt.profile_id.len() > 64
        || !attempt
            .profile_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        || !matches!(
            attempt.objective.as_str(),
            "particle-cloze"
                | "conjugation-cloze"
                | "kanji-reading"
                | "audio-listening"
                | "vocabulary-meaning"
                | "sentence-builder"
        )
        || attempt.answer.trim().is_empty()
        || attempt.answer.chars().count() > 2_000
        || attempt.source_text.trim().is_empty()
        || attempt.source_text.chars().count() > 20_000
        || attempt.dialog_id <= 0
        || attempt.occurred_at <= 0
        || attempt.item.item_type != "lexeme"
        || attempt.item.lemma.trim().is_empty()
        || attempt.item.lemma.chars().count() > 100
        || attempt
            .item
            .reading
            .as_ref()
            .is_some_and(|value| value.chars().count() > 100)
        || validate_game_hash(&attempt.game_sha256).is_err()
        || attempt.exercise_snapshot.len() > 65_536
        || attempt.rubric_snapshot.len() > 16_384
    {
        return Err(StorageError::InvalidInput(
            "snapshot ou dados da tentativa de estudo fora dos limites",
        ));
    }
    let exercise: serde_json::Value = serde_json::from_str(&attempt.exercise_snapshot)
        .map_err(|_| StorageError::InvalidInput("snapshot do exercício inválido"))?;
    let rubric: serde_json::Value = serde_json::from_str(&attempt.rubric_snapshot)
        .map_err(|_| StorageError::InvalidInput("snapshot da rubrica inválido"))?;
    let template = &exercise["template"];
    let target = &exercise["target"];
    if !exercise.is_object()
        || !rubric.is_object()
        || template["objective"].as_str() != Some(attempt.objective.as_str())
        || template["version"].as_str() != Some("kotobaboy-study-exercise-v1")
        || template["rubric"] != rubric
        || template["source"]["dialogId"].as_i64() != Some(attempt.dialog_id)
        || template["source"]["gameSha256"].as_str() != Some(attempt.game_sha256.as_str())
        || template["source"]["correctedText"].as_str() != Some(attempt.source_text.as_str())
        || target["surface"].as_str().is_none_or(str::is_empty)
        || target["lemma"]
            .as_str()
            .is_some_and(|lemma| lemma != attempt.item.lemma)
        || target["reading"].as_str() != attempt.item.reading.as_deref()
    {
        return Err(StorageError::InvalidInput(
            "snapshot do exercício não corresponde à tentativa ou fonte confirmada",
        ));
    }
    if attempt.objective == "sentence-builder" {
        let builder_pieces = exercise["builderPieces"]
            .as_array()
            .filter(|pieces| pieces.len() >= 2)
            .ok_or(StorageError::InvalidInput(
                "blocos da montagem de frase ausentes",
            ))?;
        let mut positioned_pieces = builder_pieces
            .iter()
            .map(|piece| {
                let start = piece["id"]
                    .as_str()
                    .and_then(|value| value.parse::<usize>().ok())
                    .ok_or(StorageError::InvalidInput(
                        "posicao de bloco de frase invalida",
                    ))?;
                let text = piece["text"]
                    .as_str()
                    .filter(|value| !value.is_empty())
                    .ok_or(StorageError::InvalidInput("texto do bloco ausente"))?;
                Ok((start, text))
            })
            .collect::<Result<Vec<_>, StorageError>>()?;
        positioned_pieces.sort_unstable_by_key(|(start, _)| *start);
        let target_start = target["startUtf16"]
            .as_u64()
            .and_then(|value| usize::try_from(value).ok())
            .ok_or(StorageError::InvalidInput("offset do alvo ausente"))?;
        let reconstructed_source =
            positioned_pieces
                .iter()
                .fold(String::new(), |mut source, (_, text)| {
                    source.push_str(text);
                    source
                });
        let has_duplicate_positions = positioned_pieces
            .windows(2)
            .any(|pair| pair[0].0 == pair[1].0);
        if has_duplicate_positions
            || reconstructed_source != attempt.source_text
            || !positioned_pieces
                .iter()
                .any(|(start, _)| *start == target_start)
        {
            return Err(StorageError::InvalidInput(
                "blocos da frase nao correspondem a fonte ou ao alvo",
            ));
        }
    }
    if rubric["method"].as_str() != Some("exact-nfc-trim") {
        return Err(StorageError::InvalidInput(
            "método de avaliação da tentativa não suportado",
        ));
    }
    let normalized_answer = attempt.answer.trim().nfc().collect::<String>();
    let accepted_answers =
        rubric["acceptedAnswers"]
            .as_array()
            .ok_or(StorageError::InvalidInput(
                "respostas aceitas ausentes na rubrica",
            ))?;
    let target_surface = target["surface"]
        .as_str()
        .ok_or(StorageError::InvalidInput("alvo ausente no snapshot"))?;
    let mut expected_answers = match attempt.objective.as_str() {
        "kanji-reading" | "audio-listening" => {
            let reading = target["reading"]
                .as_str()
                .filter(|reading| !reading.trim().is_empty())
                .ok_or(StorageError::InvalidInput("leitura ausente no snapshot"))?;
            vec![reading.to_owned(), katakana_to_hiragana(reading)]
        }
        "sentence-builder" => vec![attempt.source_text.clone()],
        "vocabulary-meaning" => {
            let glossary = &exercise["vocabularyGlossary"];
            let entry_id = glossary["id"].as_i64().filter(|id| *id > 0);
            let source_term = glossary["sourceTerm"]
                .as_str()
                .filter(|term| !term.trim().is_empty());
            let preferred = glossary["preferredTranslation"]
                .as_str()
                .filter(|value| !value.trim().is_empty());
            let entry_scope = glossary["gameSha256"].as_str();
            let aliases = glossary["aliases"]
                .as_array()
                .filter(|values| values.len() <= 16);
            if entry_id.is_none()
                || source_term.is_none_or(|term| {
                    term != target_surface && Some(term) != target["lemma"].as_str()
                })
                || preferred.is_none()
                || entry_scope.is_some_and(|hash| hash != attempt.game_sha256)
                || glossary["excludeFromReview"].as_bool() != Some(false)
                || aliases.is_none()
            {
                return Err(StorageError::InvalidInput("snapshot do glossario invalido"));
            }
            let mut answers = vec![preferred.unwrap().trim().to_owned()];
            for alias in aliases.unwrap() {
                let alias = alias
                    .as_str()
                    .filter(|value| !value.trim().is_empty() && value.chars().count() <= 64)
                    .ok_or(StorageError::InvalidInput(
                        "alias invalido no snapshot do glossario",
                    ))?;
                let alias = alias.trim().to_owned();
                if !answers.contains(&alias) {
                    answers.push(alias);
                }
            }
            answers
        }
        _ => vec![target_surface.to_owned()],
    };
    expected_answers.dedup();
    let actual_answers = accepted_answers
        .iter()
        .map(|answer| {
            answer
                .as_str()
                .map(str::to_owned)
                .ok_or(StorageError::InvalidInput(
                    "resposta aceita inválida na rubrica",
                ))
        })
        .collect::<Result<Vec<_>, _>>()?;
    if actual_answers != expected_answers {
        return Err(StorageError::InvalidInput(
            "respostas aceitas não correspondem ao alvo do exercício",
        ));
    }
    let expected_correct = accepted_answers
        .iter()
        .filter_map(serde_json::Value::as_str)
        .any(|answer| answer.trim().nfc().collect::<String>() == normalized_answer);
    if expected_correct != attempt.correct {
        return Err(StorageError::InvalidInput(
            "resultado da tentativa não corresponde à rubrica exata",
        ));
    }
    Ok(())
}

fn katakana_to_hiragana(reading: &str) -> String {
    reading
        .chars()
        .map(|character| {
            let code_point = character as u32;
            if (0x30a1..=0x30f6).contains(&code_point) {
                char::from_u32(code_point - 0x60).unwrap_or(character)
            } else {
                character
            }
        })
        .collect()
}

fn validate_adventure_session_id(session_id: &str) -> Result<(), StorageError> {
    if session_id.is_empty()
        || session_id.len() > 128
        || !session_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
    {
        return Err(StorageError::InvalidInput("id de sessão inválido"));
    }
    Ok(())
}

fn validate_personal_context(
    profile_id: &str,
    game_sha256: Option<&str>,
    session_id: Option<&str>,
    dialog_id: Option<i64>,
    title: &str,
    body: &str,
    max_body_chars: usize,
) -> Result<(), StorageError> {
    if profile_id.is_empty()
        || profile_id.len() > 64
        || title.trim().is_empty()
        || title.chars().count() > 100
        || body.trim().is_empty()
        || body.chars().count() > max_body_chars
        || session_id.is_some_and(|id| id.is_empty() || id.len() > 128)
        || (dialog_id.is_some() && game_sha256.is_none())
    {
        return Err(StorageError::InvalidInput(
            "anotação ou marcador fora dos limites",
        ));
    }
    if let Some(hash) = game_sha256 {
        validate_game_hash(hash)?;
    }
    Ok(())
}

fn validate_timeline_source(
    connection: &Connection,
    game_sha256: Option<&str>,
    session_id: Option<&str>,
    dialog_id: Option<i64>,
) -> Result<(), StorageError> {
    if let Some(dialog_id) = dialog_id {
        let belongs_to_context: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2 AND (?3 IS NULL OR session_id=?3))",
            params![dialog_id, game_sha256, session_id],
            |row| row.get(0),
        )?;
        if !belongs_to_context {
            return Err(StorageError::InvalidInput(
                "diálogo não pertence ao contexto informado",
            ));
        }
    }
    Ok(())
}

fn platform_name(platform: Platform) -> &'static str {
    match platform {
        Platform::Gb => "gb",
        Platform::Gbc => "gbc",
        Platform::Gba => "gba",
    }
}

fn parse_platform(platform: &str) -> Option<Platform> {
    match platform {
        "gb" => Some(Platform::Gb),
        "gbc" => Some(Platform::Gbc),
        "gba" => Some(Platform::Gba),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn identity() -> RomIdentity {
        RomIdentity {
            sha256: "a".repeat(64),
            platform: Platform::Gb,
            size_bytes: 32768,
        }
    }

    fn timeline_query(
        game_sha256: Option<&str>,
        profile_id: Option<&str>,
        session_id: Option<&str>,
        search: Option<&str>,
        cursor: Option<TimelineCursor>,
        limit: usize,
    ) -> AdventureTimelineQuery {
        AdventureTimelineQuery {
            game_sha256: game_sha256.map(str::to_owned),
            profile_id: profile_id.map(str::to_owned),
            session_id: session_id.map(str::to_owned),
            search: search.map(str::to_owned),
            cursor,
            limit,
        }
    }

    #[test]
    fn migration_is_versioned_and_catalog_upsert_deduplicates_by_hash() {
        let storage = AppStorage::in_memory().unwrap();
        storage
            .register_game(&identity(), Path::new("C:/games/one.gb"))
            .unwrap();
        storage
            .register_game(&identity(), Path::new("D:/moved/one.gb"))
            .unwrap();
        let games = storage.list_games().unwrap();
        assert_eq!(games.len(), 1);
        assert_eq!(games[0].path, PathBuf::from("D:/moved/one.gb"));
        assert_eq!(games[0].platform, Platform::Gb);
        assert_eq!(storage.schema_version().unwrap(), 26);
        let attempts_table: bool = storage
            .connection
            .lock()
            .unwrap()
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='study_attempts')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert!(attempts_table);
    }

    #[test]
    fn schema_twelve_migrates_to_attempt_snapshots_without_changing_existing_events() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("study-v12.sqlite3");
        let storage = AppStorage::open(&path).unwrap();
        let profile = LearnerProfile {
            id: "migration-profile".into(),
            name: "Migratione".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&profile).unwrap();
        let existing = LearningEvidence {
            event_id: "legacy-event".into(),
            profile_id: profile.id,
            item: LearningItemKey {
                item_type: "lexeme".into(),
                lemma: "猫".into(),
                reading: Some("ねこ".into()),
                sense_key: None,
            },
            dimension: KnowledgeDimension::Meaning,
            event_type: "answer".into(),
            correct: Some(true),
            game_sha256: None,
            dialog_id: None,
            occurred_at: 10,
        };
        storage.record_learning_evidence(&existing).unwrap();
        {
            let connection = storage.connection.lock().unwrap();
            connection
                .execute_batch("DROP TRIGGER speaker_assignment_same_game_insert; DROP TRIGGER speaker_assignment_same_game_update; DROP TABLE dialog_speaker_assignments; DROP TABLE speaker_profiles; DROP TABLE study_attempts; DROP TABLE kanji_handwriting_attempts; DROP TABLE reading_captures; DROP TABLE reading_positions; DROP TABLE translation_revisions; PRAGMA user_version=12;")
                .unwrap();
        }
        drop(storage);

        let migrated = AppStorage::open(&path).unwrap();
        assert_eq!(migrated.schema_version().unwrap(), 26);
        assert!(
            migrated
                .list_study_attempts(&existing.profile_id, 20)
                .unwrap()
                .is_empty()
        );
        let estimates = migrated.learning_estimates(&existing.profile_id).unwrap();
        assert_eq!(
            estimates
                .iter()
                .find(|estimate| estimate.dimension == KnowledgeDimension::Meaning)
                .unwrap()
                .evidence_count,
            1
        );
    }

    #[test]
    fn schema_thirteen_migrates_attempt_objective_constraint_to_audio_listening() {
        let connection = Connection::open_in_memory().unwrap();
        connection.execute_batch(
            "CREATE TABLE games (sha256 TEXT PRIMARY KEY);
             CREATE TABLE dialogs (id INTEGER PRIMARY KEY);
             CREATE TABLE learner_profiles (id TEXT PRIMARY KEY);
             CREATE TABLE learning_events (event_id TEXT PRIMARY KEY);
             CREATE TABLE study_attempts (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=13;",
        )
        .unwrap();

        migrate(&connection).unwrap();

        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let table_sql: String = connection
            .query_row(
                "SELECT sql FROM sqlite_master WHERE type='table' AND name='study_attempts'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(version, 26);
        assert!(table_sql.contains("audio-listening"));
        assert!(table_sql.contains("sentence-builder"));
    }

    #[test]
    fn schema_fourteen_migrates_attempt_objective_constraint_to_sentence_builder() {
        let connection = Connection::open_in_memory().unwrap();
        connection.execute_batch(
            "CREATE TABLE games (sha256 TEXT PRIMARY KEY);
             CREATE TABLE dialogs (id INTEGER PRIMARY KEY);
             CREATE TABLE learner_profiles (id TEXT PRIMARY KEY);
             CREATE TABLE learning_events (event_id TEXT PRIMARY KEY);
             CREATE TABLE study_attempts (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=14;",
        )
        .unwrap();
        connection
            .execute(
                "INSERT INTO learner_profiles (id) VALUES ('preserved-profile')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO learning_events (event_id) VALUES ('preserved-attempt')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO study_attempts (event_id, profile_id, objective, answer, correct, exercise_snapshot, rubric_snapshot, item_type, lemma, reading, game_sha256, dialog_id, occurred_at) VALUES ('preserved-attempt','preserved-profile','audio-listening','かな',1,'{}','{}','lexeme','準備','ジュンビ',?1,1,1)",
                ["a".repeat(64)],
            )
            .unwrap();

        migrate(&connection).unwrap();

        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let table_sql: String = connection
            .query_row(
                "SELECT sql FROM sqlite_master WHERE type='table' AND name='study_attempts'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(version, 26);
        assert!(table_sql.contains("sentence-builder"));
        let preserved_objective: String = connection
            .query_row(
                "SELECT objective FROM study_attempts WHERE event_id='preserved-attempt'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(preserved_objective, "audio-listening");
    }

    #[test]
    fn removing_catalog_entry_does_not_delete_rom_file() {
        let directory = tempfile::tempdir().unwrap();
        let rom = directory.path().join("owned.gb");
        std::fs::write(&rom, b"ROM data").unwrap();
        let storage = AppStorage::open(directory.path().join("app.sqlite3")).unwrap();
        storage.register_game(&identity(), &rom).unwrap();
        assert!(storage.remove_game(&identity().sha256).unwrap());
        assert!(rom.exists());
    }

    #[test]
    fn dialog_history_keeps_raw_text_and_tracks_manual_correction() {
        let storage = AppStorage::in_memory().unwrap();
        storage
            .register_game(&identity(), Path::new("C:/game.gb"))
            .unwrap();
        let id = storage
            .save_dialog(&identity().sha256, "かな", "仮名", "fixture-model")
            .unwrap();
        let dialogs = storage.list_dialogs(&identity().sha256).unwrap();
        assert_eq!(dialogs.len(), 1);
        assert_eq!(dialogs[0].raw_text, "かな");
        assert_eq!(dialogs[0].corrected_text.as_deref(), Some("仮名"));
        storage
            .save_translation(id, "local", "model", "", "v1", "kanji")
            .unwrap();
        assert!(storage.update_dialog_correction(id, "仮名").unwrap());
        assert_eq!(storage.list_translations(id).unwrap().len(), 1);
        assert!(storage.update_dialog_correction(id, "かな語").unwrap());
        assert!(storage.list_translations(id).unwrap().is_empty());
        assert_eq!(
            storage.list_dialogs(&identity().sha256).unwrap()[0]
                .corrected_text
                .as_deref(),
            Some("かな語")
        );
    }

    #[test]
    fn reviewed_translation_variants_are_exact_scoped_and_rollback_is_append_only() {
        let storage = AppStorage::in_memory().unwrap();
        let game = identity();
        storage
            .register_game(&game, Path::new("C:/game.gb"))
            .unwrap();
        let dialog = storage
            .save_dialog(&game.sha256, "猫", "猫", "fixture")
            .unwrap();
        let first = storage
            .save_translation_revision(dialog, "", "gato", Some("felino"), Some("Substantivo"))
            .unwrap();
        assert_eq!(
            storage
                .reviewed_translation(&game.sha256, "猫", "")
                .unwrap()
                .as_deref(),
            Some("gato")
        );
        storage
            .save_translation_revision(dialog, "", "gatinho", None, None)
            .unwrap();
        let revisions = storage.list_translation_revisions(dialog).unwrap();
        assert_eq!(revisions.len(), 2);
        assert_eq!(revisions[0].natural_text, "gatinho");
        assert_eq!(revisions[1].literal_text.as_deref(), Some("felino"));

        let restored = storage.restore_translation_revision(dialog, first).unwrap();
        let revisions = storage.list_translation_revisions(dialog).unwrap();
        assert_eq!(revisions.len(), 3);
        assert_eq!(revisions[0].id, restored);
        assert_eq!(revisions[0].restored_from_id, Some(first));
        assert_eq!(revisions[0].natural_text, "gato");
        assert_eq!(
            storage
                .reviewed_translation(&game.sha256, "猫", "")
                .unwrap()
                .as_deref(),
            Some("gato")
        );

        assert!(storage.update_dialog_correction(dialog, "猫です").unwrap());
        assert!(
            storage
                .reviewed_translation(&game.sha256, "猫です", "")
                .unwrap()
                .is_none()
        );
        assert!(
            storage
                .list_translation_revisions(dialog)
                .unwrap()
                .is_empty()
        );
    }
    #[test]
    fn study_sources_include_only_explicitly_corrected_dialog_text() {
        let storage = AppStorage::in_memory().unwrap();
        let game = identity();
        storage
            .register_game(&game, Path::new("homebrew.gb"))
            .unwrap();
        let uncorrected = storage
            .save_dialog(&game.sha256, "OCR raw", "OCR raw", "test-model")
            .unwrap();
        let corrected = storage
            .save_dialog(&game.sha256, "準備しとく", "準備しとく", "test-model")
            .unwrap();
        let manually_confirmed = storage
            .save_dialog(&game.sha256, "同じ文章", "同じ文章", "test-model")
            .unwrap();
        storage
            .update_dialog_correction(corrected, "明日までに準備しておく。")
            .unwrap();
        storage
            .update_dialog_correction(manually_confirmed, "同じ文章")
            .unwrap();

        let sources = storage.list_corrected_study_sources(100).unwrap();
        assert_eq!(sources.len(), 2);
        let corrected_source = sources
            .iter()
            .find(|source| source.dialog_id == corrected)
            .unwrap();
        assert_eq!(corrected_source.game_sha256, game.sha256);
        assert_eq!(corrected_source.corrected_text, "明日までに準備しておく。");
        assert!(
            sources
                .iter()
                .any(|source| source.dialog_id == manually_confirmed)
        );
        assert!(!sources.iter().any(|source| source.dialog_id == uncorrected));
    }

    #[test]
    fn game_corpus_sample_is_bounded_and_uses_latest_corrected_dialogs() {
        let storage = AppStorage::in_memory().unwrap();
        storage
            .register_game(&identity(), Path::new("C:/game.gb"))
            .unwrap();
        let first = storage
            .save_dialog(&identity().sha256, "古い文章", "古い修正", "fixture")
            .unwrap();
        let latest = storage
            .save_dialog(&identity().sha256, "新しい文章", "新しい文章", "fixture")
            .unwrap();
        storage
            .update_dialog_correction(latest, "直した文章")
            .unwrap();

        let sample = storage.game_corpus_sample(&identity().sha256, 1).unwrap();
        assert_eq!(sample.total_dialog_count, 2);
        assert_eq!(sample.dialogs.len(), 1);
        assert_eq!(sample.dialogs[0].id, latest);
        assert_eq!(sample.dialogs[0].raw_text, "新しい文章");
        assert_eq!(
            sample.dialogs[0].corrected_text.as_deref(),
            Some("直した文章")
        );

        let requested_zero = storage.game_corpus_sample(&identity().sha256, 0).unwrap();
        assert_eq!(requested_zero.dialogs.len(), 1);
        let recent = storage
            .list_recent_dialogs(&identity().sha256, 100)
            .unwrap();
        assert_eq!(recent.len(), 2);
        assert_eq!(recent[0].id, latest);
        assert_eq!(recent[0].corrected_text.as_deref(), Some("直した文章"));
        assert!(first < latest);
        assert!(storage.game_corpus_sample("invalid", 5).is_err());
    }

    #[test]
    fn dialog_persists_capture_provenance_without_image_bytes() {
        let storage = AppStorage::in_memory().unwrap();
        storage
            .register_game(&identity(), Path::new("C:/game.gb"))
            .unwrap();
        let metadata = OcrCaptureMetadata {
            crop_sha256: "b".repeat(64),
            roi_x: 12,
            roi_y: 24,
            roi_width: 80,
            roi_height: 30,
            frame_width: 160,
            frame_height: 144,
            preprocessing: "nearest-4x".into(),
            ocr_elapsed_ms: 417,
        };
        storage
            .save_dialog_with_capture(
                &identity().sha256,
                "かな",
                "かな",
                "model-r1",
                Some(&metadata),
            )
            .unwrap();
        let dialog = storage.list_dialogs(&identity().sha256).unwrap().remove(0);
        let expected_hash = "b".repeat(64);
        assert_eq!(dialog.crop_sha256.as_deref(), Some(expected_hash.as_str()));
        assert_eq!(
            (
                dialog.roi_x,
                dialog.roi_y,
                dialog.roi_width,
                dialog.roi_height
            ),
            (Some(12), Some(24), Some(80), Some(30))
        );
        assert_eq!(
            (dialog.frame_width, dialog.frame_height),
            (Some(160), Some(144))
        );
        assert_eq!(dialog.preprocessing.as_deref(), Some("nearest-4x"));
        assert_eq!(dialog.ocr_elapsed_ms, Some(417));
        let connection = storage.connection.lock().unwrap();
        let stores_crop_image: bool = connection.query_row("SELECT EXISTS(SELECT 1 FROM pragma_table_info('dialogs') WHERE name IN ('crop_png','crop_bytes'))", [], |row| row.get(0)).unwrap();
        assert!(!stores_crop_image);
    }

    #[test]
    fn dialog_rejects_capture_roi_outside_native_frame() {
        let storage = AppStorage::in_memory().unwrap();
        storage
            .register_game(&identity(), Path::new("C:/game.gb"))
            .unwrap();
        let metadata = OcrCaptureMetadata {
            crop_sha256: "c".repeat(64),
            roi_x: 159,
            roi_y: 0,
            roi_width: 2,
            roi_height: 8,
            frame_width: 160,
            frame_height: 144,
            preprocessing: "original".into(),
            ocr_elapsed_ms: 12,
        };
        assert!(
            storage
                .save_dialog_with_capture(
                    &identity().sha256,
                    "かな",
                    "かな",
                    "model-r1",
                    Some(&metadata)
                )
                .is_err()
        );
        assert!(storage.list_dialogs(&identity().sha256).unwrap().is_empty());
    }

    #[test]
    fn removing_dialog_deletes_capture_reference_only_after_last_use() {
        let storage = AppStorage::in_memory().unwrap();
        storage
            .register_game(&identity(), Path::new("C:/game.gb"))
            .unwrap();
        let metadata = OcrCaptureMetadata {
            crop_sha256: "d".repeat(64),
            roi_x: 0,
            roi_y: 0,
            roi_width: 10,
            roi_height: 10,
            frame_width: 160,
            frame_height: 144,
            preprocessing: "original".into(),
            ocr_elapsed_ms: 1,
        };
        let first = storage
            .save_dialog_with_capture(&identity().sha256, "a", "a", "model", Some(&metadata))
            .unwrap();
        let second = storage
            .save_dialog_with_capture(&identity().sha256, "a", "a", "model", Some(&metadata))
            .unwrap();
        storage
            .save_translation(first, "local", "model", "", "v1", "A")
            .unwrap();
        storage
            .save_vocabulary(
                &identity().sha256,
                "a",
                None,
                None,
                "a source phrase",
                Some(first),
            )
            .unwrap();
        assert_eq!(storage.remove_dialog(first).unwrap(), (true, None));
        assert!(storage.list_translations(first).unwrap().is_empty());
        assert_eq!(
            storage.list_vocabulary().unwrap()[0]
                .source_phrase
                .as_deref(),
            Some("a source phrase")
        );
        assert_eq!(
            storage.remove_dialog(second).unwrap(),
            (true, Some(metadata.crop_sha256))
        );
        assert_eq!(storage.remove_dialog(second).unwrap(), (false, None));
    }

    #[test]
    fn removing_game_returns_only_capture_hashes_without_remaining_references() {
        let storage = AppStorage::in_memory().unwrap();
        let first = identity();
        let second = RomIdentity {
            sha256: "e".repeat(64),
            platform: Platform::Gb,
            size_bytes: 32768,
        };
        storage
            .register_game(&first, Path::new("C:/one.gb"))
            .unwrap();
        storage
            .register_game(&second, Path::new("C:/two.gb"))
            .unwrap();
        let shared = OcrCaptureMetadata {
            crop_sha256: "f".repeat(64),
            roi_x: 0,
            roi_y: 0,
            roi_width: 10,
            roi_height: 10,
            frame_width: 160,
            frame_height: 144,
            preprocessing: "original".into(),
            ocr_elapsed_ms: 5,
        };
        storage
            .save_dialog_with_capture(&first.sha256, "a", "a", "model", Some(&shared))
            .unwrap();
        storage
            .save_dialog_with_capture(&second.sha256, "b", "b", "model", Some(&shared))
            .unwrap();
        assert_eq!(
            storage.remove_game_with_captures(&first.sha256).unwrap(),
            (true, vec![])
        );
        assert_eq!(
            storage.remove_game_with_captures(&second.sha256).unwrap(),
            (true, vec![shared.crop_sha256])
        );
    }

    #[test]
    fn migration_from_schema_three_adds_capture_and_translation_provenance() {
        let connection = Connection::open_in_memory().unwrap();
        connection.execute_batch("CREATE TABLE dialogs (id INTEGER PRIMARY KEY, crop_sha256 TEXT, raw_text TEXT NOT NULL, corrected_text TEXT, captured_at INTEGER NOT NULL DEFAULT 0); CREATE TABLE translations (id INTEGER PRIMARY KEY, dialog_id INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, translated_text TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(dialog_id, provider, model)); PRAGMA user_version=3;").unwrap();
        migrate(&connection).unwrap();
        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let has_roi: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('dialogs') WHERE name='roi_x')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(version, 26);
        assert!(has_roi);
        let has_correction_confirmation: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('dialogs') WHERE name='correction_confirmed')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert!(has_correction_confirmation);
        let has_cache_key: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('translations') WHERE name='provider_version')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert!(has_cache_key);
        let has_cards: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='study_cards')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let has_review_history: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='study_review_events')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert!(has_cards && has_review_history);
        let has_notes = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='personal_notes')",
            [],
            |row| row.get::<_, bool>(0),
        ).unwrap();
        let has_bookmarks = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='context_bookmarks')",
            [],
            |row| row.get::<_, bool>(0),
        ).unwrap();
        assert!(has_notes && has_bookmarks);
    }

    #[test]
    fn translation_context_uses_only_three_latest_dialogs_from_same_session() {
        let storage = AppStorage::in_memory().unwrap();
        let rom = identity();
        storage
            .register_game(&rom, Path::new("C:/game.gb"))
            .unwrap();
        for phrase in ["old", "second", "third", "fourth"] {
            storage
                .save_dialog_in_session(
                    &rom.sha256,
                    phrase,
                    phrase,
                    "fixture-ocr",
                    None,
                    "session-a",
                )
                .unwrap();
        }
        storage
            .save_dialog_in_session(
                &rom.sha256,
                "other session",
                "other session",
                "fixture-ocr",
                None,
                "session-b",
            )
            .unwrap();
        assert_eq!(
            storage
                .recent_translation_context(&rom.sha256, "session-a")
                .unwrap(),
            "second\nthird\nfourth"
        );
        assert_eq!(
            storage
                .recent_translation_context(&rom.sha256, "session-b")
                .unwrap(),
            "other session"
        );
        storage
            .save_dialog_in_session(
                &rom.sha256,
                "",
                &"x".repeat(1_500),
                "fixture-ocr",
                None,
                "session-a",
            )
            .unwrap();
        let bounded = storage
            .recent_translation_context(&rom.sha256, "session-a")
            .unwrap();
        assert_eq!(bounded.chars().count(), 1_000);
        assert!(bounded.ends_with(&"x".repeat(999)));
    }

    #[test]
    fn translation_cache_is_versioned_by_dialog_provider_and_model() {
        let storage = AppStorage::in_memory().unwrap();
        storage
            .register_game(&identity(), Path::new("C:/game.gb"))
            .unwrap();
        let id = storage
            .save_dialog(&identity().sha256, "猫", "猫", "ocr-v1")
            .unwrap();
        storage
            .save_translation(
                id,
                "Ollama local",
                "qwen2.5:7b",
                "",
                "ollama-api-generate/prompt-v2",
                "gato",
            )
            .unwrap();
        storage
            .save_translation(
                id,
                "Ollama local",
                "qwen2.5:7b",
                "",
                "ollama-api-generate/prompt-v2",
                "gato doméstico",
            )
            .unwrap();
        storage
            .save_translation(
                id,
                "Ollama local",
                "qwen2.5:7b",
                "prior line",
                "ollama-api-generate/prompt-v2",
                "contextual cat",
            )
            .unwrap();
        let translations = storage.list_translations(id).unwrap();
        assert_eq!(translations.len(), 2);
        assert!(translations.iter().any(|item| item.context.is_empty()));
        assert!(translations.iter().any(|item| item.context == "prior line"));
        assert!(
            translations
                .iter()
                .all(|item| item.source_text.chars().count() == 1)
        );
        assert!(
            translations
                .iter()
                .all(|item| item.provider_version == "ollama-api-generate/prompt-v2")
        );
        assert_eq!(
            storage
                .cached_translation(
                    "猫",
                    "prior line",
                    "Ollama local",
                    "qwen2.5:7b",
                    "ollama-api-generate/prompt-v2",
                )
                .unwrap()
                .as_deref(),
            Some("contextual cat")
        );
        assert!(
            storage
                .cached_translation(
                    "猫",
                    "prior line",
                    "Ollama local",
                    "qwen2.5:7b",
                    "ollama-api-generate/prompt-v1",
                )
                .unwrap()
                .is_none()
        );
        let connection = storage.connection.lock().unwrap();
        let (count, text): (i64, String) = connection
            .query_row(
                "SELECT count(*), max(translated_text) FROM translations WHERE dialog_id=?1",
                [id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        assert_eq!(count, 2);
        assert_eq!(text, "gato doméstico");
    }

    #[test]
    fn glossary_is_scoped_and_game_terms_override_global_terms() {
        let storage = AppStorage::in_memory().unwrap();
        storage
            .register_game(&identity(), Path::new("C:/game.gb"))
            .unwrap();
        let global = GlossaryEntry {
            id: 0,
            game_sha256: None,
            source_term: "王様".into(),
            reading: Some("おうさま".into()),
            preferred_translation: "rei".into(),
            aliases: vec!["王".into()],
            note: None,
            exclude_from_review: false,
            updated_at: 0,
        };
        let scoped = GlossaryEntry {
            game_sha256: Some(identity().sha256),
            preferred_translation: "rei de Fogo".into(),
            ..global.clone()
        };
        storage.upsert_glossary_entry(&global).unwrap();
        storage.upsert_glossary_entry(&scoped).unwrap();
        let matching = storage
            .matching_glossary(Some(&identity().sha256), "王様が来た", 32)
            .unwrap();
        assert_eq!(matching.len(), 1);
        assert_eq!(matching[0].preferred_translation, "rei de Fogo");
        assert_eq!(storage.list_glossary(None).unwrap().len(), 1);
        assert_eq!(
            storage
                .list_glossary(Some(&identity().sha256))
                .unwrap()
                .len(),
            2
        );
    }

    #[test]
    fn glossary_rejects_invalid_hash_and_overlong_terms() {
        let storage = AppStorage::in_memory().unwrap();
        let entry = GlossaryEntry {
            id: 0,
            game_sha256: Some("not-a-hash".into()),
            source_term: "王様".into(),
            reading: None,
            preferred_translation: "rei".into(),
            aliases: vec![],
            note: None,
            exclude_from_review: false,
            updated_at: 0,
        };
        assert!(storage.upsert_glossary_entry(&entry).is_err());
        let entry = GlossaryEntry {
            game_sha256: None,
            source_term: "語".repeat(65),
            ..entry
        };
        assert!(storage.upsert_glossary_entry(&entry).is_err());
    }

    #[test]
    fn glossary_import_is_transactional_and_replaces_duplicate_keys() {
        let storage = AppStorage::in_memory().unwrap();
        let valid = GlossaryEntry {
            id: 0,
            game_sha256: None,
            source_term: "猫".into(),
            reading: Some("ねこ".into()),
            preferred_translation: "gato".into(),
            aliases: vec![],
            note: None,
            exclude_from_review: false,
            updated_at: 0,
        };
        let invalid = GlossaryEntry {
            source_term: "".into(),
            ..valid.clone()
        };
        assert!(
            storage
                .import_glossary_entries(&[valid.clone(), invalid])
                .is_err()
        );
        assert!(storage.list_glossary(None).unwrap().is_empty());

        let replacement = GlossaryEntry {
            preferred_translation: "felino".into(),
            ..valid.clone()
        };
        assert_eq!(
            storage
                .import_glossary_entries(&[valid, replacement])
                .unwrap(),
            2
        );
        assert_eq!(
            storage.list_glossary(None).unwrap()[0].preferred_translation,
            "felino"
        );
        assert_eq!(storage.list_glossary(None).unwrap().len(), 1);
    }

    #[test]
    fn story_context_obeys_game_session_and_dialog_cursor() {
        let storage = AppStorage::in_memory().unwrap();
        let first_game = identity();
        let mut second_game = identity();
        second_game.sha256 = "b".repeat(64);
        storage
            .register_game(&first_game, Path::new("C:/one.gb"))
            .unwrap();
        storage
            .register_game(&second_game, Path::new("C:/two.gb"))
            .unwrap();
        let entity = storage
            .save_knowledge_entity(&first_game.sha256, "character", "Mika", &[])
            .unwrap();
        let first = storage
            .save_dialog_in_session(
                &first_game.sha256,
                "私はミカです",
                "私はミカです",
                "fixture",
                None,
                "session-one",
            )
            .unwrap();
        let future = storage
            .save_dialog_in_session(
                &first_game.sha256,
                "未来の町へ行く",
                "未来の町へ行く",
                "fixture",
                None,
                "session-one",
            )
            .unwrap();
        let other_session = storage
            .save_dialog_in_session(
                &first_game.sha256,
                "別の冒険",
                "別の冒険",
                "fixture",
                None,
                "session-two",
            )
            .unwrap();
        let other_game_dialog = storage
            .save_dialog_in_session(
                &second_game.sha256,
                "ミカは王だ",
                "ミカは王だ",
                "fixture",
                None,
                "session-one",
            )
            .unwrap();
        storage
            .save_knowledge_assertion(
                entity,
                &first_game.sha256,
                "session-one",
                first,
                "The speaker identifies as Mika",
                "observation",
            )
            .unwrap();
        storage
            .save_knowledge_assertion(
                entity,
                &first_game.sha256,
                "session-one",
                future,
                "Future destination is the town",
                "inference",
            )
            .unwrap();
        storage
            .save_knowledge_assertion(
                entity,
                &first_game.sha256,
                "session-two",
                other_session,
                "Other branch fact",
                "humanConfirmed",
            )
            .unwrap();
        assert!(
            storage
                .save_knowledge_assertion(
                    entity,
                    &first_game.sha256,
                    "session-one",
                    other_game_dialog,
                    "Cross-game fact",
                    "observation"
                )
                .is_err()
        );

        let bundle = storage
            .context_bundle(&first_game.sha256, "session-one", first, "", 4_000)
            .unwrap();
        assert!(bundle.text.contains("The speaker identifies as Mika"));
        assert!(!bundle.text.contains("Future destination"));
        assert!(!bundle.text.contains("Other branch fact"));
        assert!(!bundle.text.contains("Cross-game fact"));
        assert_eq!(bundle.dialog_ids, vec![first]);
        assert!(
            storage
                .context_bundle(&first_game.sha256, "session-one", other_session, "", 4_000)
                .is_err()
        );
    }

    #[test]
    fn knowledge_assertion_edits_and_archival_are_reversible_and_excluded_from_context() {
        let storage = AppStorage::in_memory().unwrap();
        let game = identity();
        storage
            .register_game(&game, Path::new("C:/games/context.gb"))
            .unwrap();
        let dialog_id = storage
            .save_dialog_in_session(
                &game.sha256,
                "ミカは町へ行く",
                "ミカは町へ行く",
                "fixture",
                None,
                "session-one",
            )
            .unwrap();
        let entity_id = storage
            .save_knowledge_entity(&game.sha256, "character", "ミカ", &[])
            .unwrap();
        let assertion_id = storage
            .save_knowledge_assertion(
                entity_id,
                &game.sha256,
                "session-one",
                dialog_id,
                "Mika goes to the town",
                "inference",
            )
            .unwrap();

        storage
            .revise_knowledge_assertion(
                &game.sha256,
                assertion_id,
                "Mika may go to the town",
                "humanConfirmed",
            )
            .unwrap();
        let revisions = storage
            .list_knowledge_assertion_revisions(&game.sha256, assertion_id)
            .unwrap();
        let original = revisions.first().unwrap();
        assert_eq!(original.statement, "Mika goes to the town");
        assert_eq!(original.origin, "inference");
        let revised_bundle = storage
            .context_bundle(&game.sha256, "session-one", dialog_id, "", 4_000)
            .unwrap();
        assert!(revised_bundle.text.contains("Mika may go to the town"));

        storage
            .archive_knowledge_assertion(&game.sha256, assertion_id)
            .unwrap();
        let archived = storage
            .list_knowledge_assertions(&game.sha256)
            .unwrap()
            .into_iter()
            .find(|assertion| assertion.id == assertion_id)
            .unwrap();
        assert!(archived.deleted_at.is_some());
        assert!(
            storage
                .context_bundle(&game.sha256, "session-one", dialog_id, "", 4_000)
                .unwrap()
                .text
                .is_empty()
        );

        storage
            .restore_knowledge_assertion_revision(&game.sha256, assertion_id, original.id)
            .unwrap();
        let restored_bundle = storage
            .context_bundle(&game.sha256, "session-one", dialog_id, "", 4_000)
            .unwrap();
        assert!(restored_bundle.text.contains("Mika goes to the town"));
        assert!(!restored_bundle.text.contains("Mika may go"));
    }

    #[test]
    fn speaker_profiles_and_manual_dialog_assignments_are_game_scoped() {
        let storage = AppStorage::in_memory().unwrap();
        let first_game = identity();
        let mut second_game = identity();
        second_game.sha256 = "c".repeat(64);
        storage
            .register_game(&first_game, Path::new("C:/games/speaker-one.gb"))
            .unwrap();
        storage
            .register_game(&second_game, Path::new("C:/games/speaker-two.gb"))
            .unwrap();
        let character = storage
            .save_knowledge_entity(&first_game.sha256, "character", "Mika", &[])
            .unwrap();
        let other_character = storage
            .save_knowledge_entity(&second_game.sha256, "character", "Mika", &[])
            .unwrap();
        let first_dialog = storage
            .save_dialog_in_session(
                &first_game.sha256,
                "うち、行くわ",
                "うち、行くわ",
                "fixture",
                None,
                "speaker-session",
            )
            .unwrap();
        let other_dialog = storage
            .save_dialog_in_session(
                &second_game.sha256,
                "私は行きます",
                "私は行きます",
                "fixture",
                None,
                "speaker-session",
            )
            .unwrap();
        let profile_id = storage
            .save_speaker_profile(
                &first_game.sha256,
                &SpeakerProfileDraft {
                    entity_id: character,
                    pronouns: Some("うち (observado; sujeito incerto)".into()),
                    honorifics: Some("さん usado em uma captura".into()),
                    formality: Some("coloquial nesta amostra".into()),
                    contractions: Some("contrações observadas em duas capturas".into()),
                    dialect: None,
                    recurring_expressions: vec!["うち".into(), "わ".into()],
                },
            )
            .unwrap();
        assert_eq!(
            storage.list_speaker_profiles(&first_game.sha256).unwrap()[0].recurring_expressions,
            vec!["うち", "わ"]
        );
        assert!(
            storage
                .save_speaker_profile(
                    &first_game.sha256,
                    &SpeakerProfileDraft {
                        entity_id: other_character,
                        pronouns: None,
                        honorifics: None,
                        formality: None,
                        contractions: None,
                        dialect: None,
                        recurring_expressions: vec![],
                    }
                )
                .is_err()
        );
        storage
            .assign_dialog_speaker(&first_game.sha256, first_dialog, Some(profile_id))
            .unwrap();
        assert_eq!(
            storage
                .list_dialog_speaker_assignments(&first_game.sha256)
                .unwrap(),
            vec![DialogSpeakerAssignment {
                dialog_id: first_dialog,
                speaker_profile_id: Some(profile_id)
            }]
        );
        assert!(
            storage
                .assign_dialog_speaker(&first_game.sha256, other_dialog, Some(profile_id))
                .is_err()
        );
        storage
            .assign_dialog_speaker(&first_game.sha256, first_dialog, None)
            .unwrap();
        assert!(
            storage
                .list_dialog_speaker_assignments(&first_game.sha256)
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn schema_twenty_two_migrates_to_speaker_profiles_without_losing_dialogs() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("story-v22.sqlite3");
        let storage = AppStorage::open(&path).unwrap();
        let game = identity();
        storage
            .register_game(&game, Path::new("C:/games/story-v22.gb"))
            .unwrap();
        let entity_id = storage
            .save_knowledge_entity(&game.sha256, "character", "Mika", &[])
            .unwrap();
        let dialog_id = storage
            .save_dialog_in_session(
                &game.sha256,
                "私はミカです",
                "私はミカです",
                "fixture",
                None,
                "migration-session",
            )
            .unwrap();
        {
            let connection = storage.connection.lock().unwrap();
            connection
                .execute_batch(
                    "DROP TRIGGER speaker_assignment_same_game_insert;
                 DROP TRIGGER speaker_assignment_same_game_update;
                 DROP TABLE dialog_speaker_assignments;
                 DROP TABLE speaker_profiles;
                 PRAGMA user_version=22;",
                )
                .unwrap();
        }
        drop(storage);

        let migrated = AppStorage::open(&path).unwrap();
        assert_eq!(migrated.schema_version().unwrap(), 26);
        assert_eq!(
            migrated
                .list_knowledge_entities(&game.sha256)
                .unwrap()
                .len(),
            1
        );
        assert_eq!(migrated.list_dialogs(&game.sha256).unwrap().len(), 1);
        let profile_id = migrated
            .save_speaker_profile(
                &game.sha256,
                &SpeakerProfileDraft {
                    entity_id,
                    pronouns: None,
                    honorifics: None,
                    formality: Some("formal".into()),
                    contractions: None,
                    dialect: None,
                    recurring_expressions: vec![],
                },
            )
            .unwrap();
        migrated
            .assign_dialog_speaker(&game.sha256, dialog_id, Some(profile_id))
            .unwrap();
        assert_eq!(
            migrated
                .list_dialog_speaker_assignments(&game.sha256)
                .unwrap()
                .len(),
            1
        );
    }

    #[test]
    fn schema_twenty_three_adds_writing_dimension_without_losing_attempts_or_events() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "PRAGMA foreign_keys=ON;
                 CREATE TABLE learner_profiles(id TEXT PRIMARY KEY);
                 CREATE TABLE learning_items(
                    id INTEGER PRIMARY KEY,
                    profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                    item_type TEXT NOT NULL,
                    lemma TEXT NOT NULL,
                    reading TEXT NOT NULL DEFAULT '',
                    sense_key TEXT NOT NULL DEFAULT '',
                    UNIQUE(profile_id,item_type,lemma,reading,sense_key)
                 );
                 CREATE TABLE dialogs(id INTEGER PRIMARY KEY, game_sha256 TEXT);
                 CREATE TABLE learning_events(
                    event_id TEXT PRIMARY KEY NOT NULL,
                    profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                    item_id INTEGER NOT NULL REFERENCES learning_items(id) ON DELETE CASCADE,
                    dimension TEXT NOT NULL CHECK(dimension IN ('recognition','meaning','reading','sentenceUse','retention')),
                    event_type TEXT NOT NULL CHECK(event_type IN ('exposure','lookup','reveal','answer','review','selfAssessment')),
                    correct INTEGER CHECK(correct IN (0,1) OR correct IS NULL),
                    game_sha256 TEXT,
                    dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                    occurred_at INTEGER NOT NULL,
                    excluded_at INTEGER,
                    CHECK((event_type IN ('answer','review','selfAssessment') AND correct IS NOT NULL) OR (event_type NOT IN ('answer','review','selfAssessment') AND correct IS NULL))
                 );
                 CREATE INDEX learning_events_projection_idx ON learning_events(profile_id,item_id,dimension,occurred_at,event_id);
                 CREATE INDEX learning_events_active_projection_idx ON learning_events(profile_id,item_id,dimension,occurred_at) WHERE excluded_at IS NULL;
                 CREATE TABLE study_attempts(
                    event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                    profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                    objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening','sentence-builder','vocabulary-meaning')),
                    answer TEXT NOT NULL CHECK(length(answer)<=2000),
                    correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                    exercise_snapshot TEXT NOT NULL,
                    rubric_snapshot TEXT NOT NULL,
                    item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                    lemma TEXT NOT NULL,
                    reading TEXT NOT NULL DEFAULT '',
                    game_sha256 TEXT NOT NULL,
                    dialog_id INTEGER NOT NULL,
                    occurred_at INTEGER NOT NULL
                 );
                 CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id,occurred_at DESC,event_id DESC);
                 INSERT INTO learner_profiles VALUES ('profile');
                 INSERT INTO dialogs(id) VALUES (1);
                 INSERT INTO learning_items VALUES (1,'profile','lexeme','読む','ヨム','');
                 INSERT INTO learning_events VALUES ('legacy-answer','profile',1,'reading','answer',1,NULL,NULL,100,NULL);
                 INSERT INTO study_attempts VALUES ('legacy-answer','profile','kanji-reading','よむ',1,'{}','{}','lexeme','読む','ヨム',printf('%064d',0),1,100);
                 PRAGMA user_version=23;",
            )
            .unwrap();

        migrate(&connection).unwrap();

        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let (event_count, attempt_count): (i64, i64) = connection
            .query_row(
                "SELECT (SELECT COUNT(*) FROM learning_events WHERE event_id='legacy-answer'), (SELECT COUNT(*) FROM study_attempts WHERE event_id='legacy-answer')",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        let writing_allowed: bool = connection
            .query_row(
                "SELECT sql LIKE '%writing%' FROM sqlite_master WHERE type='table' AND name='learning_events'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(version, 26);
        assert_eq!(event_count, 1);
        assert_eq!(attempt_count, 1);
        assert!(writing_allowed);
        let foreign_keys_valid: bool = connection
            .query_row(
                "SELECT NOT EXISTS(SELECT 1 FROM pragma_foreign_key_check)",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert!(foreign_keys_valid);
    }

    #[test]
    fn database_backup_uses_sqlite_snapshot_and_embeds_versioned_manifest() {
        let storage = AppStorage::in_memory().unwrap();
        let directory = tempfile::tempdir().unwrap();
        let backup_path = directory.path().join("kotobaboy-test.kbbackup");
        storage
            .backup_database(&backup_path, 1_704_240_000)
            .unwrap();
        let backup = Connection::open(&backup_path).unwrap();
        let integrity: String = backup
            .query_row("PRAGMA integrity_check", [], |row| row.get(0))
            .unwrap();
        let (schema, created_at, format): (i64, i64, i64) = backup
            .query_row(
                "SELECT schema_version,created_at,format_version FROM kotobaboy_backup_manifest",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .unwrap();
        assert_eq!(integrity, "ok");
        assert_eq!(schema, 26);
        assert_eq!(created_at, 1_704_240_000);
        assert_eq!(format, 1);

        let preview = AppStorage::inspect_database_backup(&backup_path, 26).unwrap();
        assert_eq!(preview.schema_version, 26);
        assert_eq!(preview.supported_schema_version, 26);
        assert_eq!(preview.format_version, 1);
        assert_eq!(preview.created_at, 1_704_240_000);
        assert!(!preview.requires_migration);
    }

    #[test]
    fn backup_inspection_rejects_corrupt_incomplete_and_newer_schema_files() {
        let directory = tempfile::tempdir().unwrap();
        let corrupt_path = directory.path().join("corrupt.kbbackup");
        std::fs::write(&corrupt_path, b"not a sqlite database").unwrap();
        assert!(AppStorage::inspect_database_backup(&corrupt_path, 26).is_err());

        let newer_path = directory.path().join("newer.kbbackup");
        let newer = Connection::open(&newer_path).unwrap();
        newer.execute_batch(
            "CREATE TABLE kotobaboy_backup_manifest (schema_version INTEGER NOT NULL, created_at INTEGER NOT NULL, format_version INTEGER NOT NULL);
             INSERT INTO kotobaboy_backup_manifest VALUES (27, 1, 1);
             PRAGMA user_version=27;",
        ).unwrap();
        drop(newer);
        assert!(matches!(
            AppStorage::inspect_database_backup(&newer_path, 26),
            Err(StorageError::UnsupportedSchema(27))
        ));

        let incomplete_path = directory.path().join("incomplete.kbbackup");
        let incomplete = Connection::open(&incomplete_path).unwrap();
        incomplete.execute_batch(
            "CREATE TABLE kotobaboy_backup_manifest (schema_version INTEGER NOT NULL, created_at INTEGER NOT NULL, format_version INTEGER NOT NULL);
             INSERT INTO kotobaboy_backup_manifest VALUES (13, 1, 1);
             PRAGMA user_version=13;",
        ).unwrap();
        drop(incomplete);
        assert!(matches!(
            AppStorage::inspect_database_backup(&incomplete_path, 26),
            Err(StorageError::InvalidInput(_))
        ));
    }

    #[test]
    fn database_backup_restore_preserves_rollback_and_replaces_active_data() {
        let directory = tempfile::tempdir().unwrap();
        let source = AppStorage::in_memory().unwrap();
        source
            .create_learner_profile(&LearnerProfile {
                id: "restored-profile".into(),
                name: "Restored".into(),
                created_at: 1,
            })
            .unwrap();
        let backup_path = directory.path().join("source.kbbackup");
        source.backup_database(&backup_path, 1_704_240_000).unwrap();

        let database_path = directory.path().join("active.sqlite3");
        let active = AppStorage::open(&database_path).unwrap();
        active
            .create_learner_profile(&LearnerProfile {
                id: "old-profile".into(),
                name: "Old".into(),
                created_at: 2,
            })
            .unwrap();
        let rollback_path = active.restore_database_backup(&backup_path).unwrap();

        let profiles = active.list_learner_profiles().unwrap();
        assert_eq!(profiles.len(), 1);
        assert_eq!(profiles[0].id, "restored-profile");
        let journal_mode: String = active
            .connection
            .lock()
            .unwrap()
            .query_row("PRAGMA journal_mode", [], |row| row.get(0))
            .unwrap();
        assert_eq!(journal_mode, "wal");
        let rollback = AppStorage::inspect_database_backup(&rollback_path, 26).unwrap();
        assert_eq!(rollback.schema_version, 26);
        let rollback_db = Connection::open(rollback_path).unwrap();
        let old_profile_exists: i64 = rollback_db
            .query_row(
                "SELECT COUNT(*) FROM learner_profiles WHERE id='old-profile'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(old_profile_exists, 1);
    }

    #[test]
    fn database_backup_restore_migrates_older_supported_schema_in_staging() {
        let directory = tempfile::tempdir().unwrap();
        let source = AppStorage::in_memory().unwrap();
        {
            let connection = source.connection.lock().unwrap();
            connection
                .execute_batch("DROP TRIGGER speaker_assignment_same_game_insert; DROP TRIGGER speaker_assignment_same_game_update; DROP TABLE dialog_speaker_assignments; DROP TABLE speaker_profiles; DROP TABLE kanji_handwriting_attempts; DROP TABLE reading_captures; DROP TABLE reading_positions; DROP TABLE translation_revisions; PRAGMA user_version=16;")
                .unwrap();
        }
        let backup_path = directory.path().join("schema-sixteen.kbbackup");
        source.backup_database(&backup_path, 1_704_240_000).unwrap();
        assert!(
            AppStorage::inspect_database_backup(&backup_path, 26)
                .unwrap()
                .requires_migration
        );

        let active = AppStorage::open(directory.path().join("active.sqlite3")).unwrap();
        active.restore_database_backup(&backup_path).unwrap();
        assert_eq!(active.schema_version().unwrap(), 26);
        let restored_table_exists: i64 = active
            .connection
            .lock()
            .unwrap()
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='kanji_handwriting_attempts'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(restored_table_exists, 1);
    }

    #[test]
    fn analytics_are_profile_scoped_deduplicated_and_goal_persists_per_profile() {
        assert_eq!(bounded_count(-1), 0);
        assert_eq!(bounded_count(i64::MAX), u32::MAX);
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "analytics-a".into(),
            name: "A".into(),
            created_at: 0,
        };
        let other = LearnerProfile {
            id: "analytics-b".into(),
            name: "B".into(),
            created_at: 0,
        };
        storage.create_learner_profile(&profile).unwrap();
        storage.create_learner_profile(&other).unwrap();
        let item = LearningItemKey {
            item_type: "lexeme".into(),
            lemma: "明日".into(),
            reading: None,
            sense_key: None,
        };
        let evidence = LearningEvidence {
            event_id: "analytics-event-1".into(),
            profile_id: profile.id.clone(),
            item: item.clone(),
            dimension: KnowledgeDimension::Meaning,
            event_type: "answer".into(),
            correct: Some(true),
            game_sha256: Some("a".repeat(64)),
            dialog_id: None,
            occurred_at: 1_704_153_600,
        };
        assert!(storage.record_learning_evidence(&evidence).unwrap());
        assert!(!storage.record_learning_evidence(&evidence).unwrap());
        let mut other_evidence = evidence.clone();
        other_evidence.event_id = "analytics-event-2".into();
        other_evidence.profile_id = other.id.clone();
        storage.record_learning_evidence(&other_evidence).unwrap();
        let rows = storage
            .daily_learning_analytics(&profile.id, 30, None, 1_704_240_000)
            .unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].answers, 1);
        assert_eq!(rows[0].correct_answers, 1);
        assert_eq!(
            storage
                .daily_learning_analytics(&profile.id, 30, Some(&"b".repeat(64)), 1_704_240_000)
                .unwrap()
                .len(),
            0
        );
        assert_eq!(
            storage
                .daily_learning_analytics(&other.id, 30, None, 1_704_240_000)
                .unwrap()[0]
                .answers,
            1
        );
        let history = storage.list_learning_evidence(&profile.id, 200).unwrap();
        assert_eq!(history.len(), 1);
        assert_eq!(history[0].item.lemma, item.lemma);
        assert_eq!(history[0].excluded_at, None);
        assert!(
            storage
                .set_learning_evidence_excluded(&profile.id, &evidence.event_id, true)
                .unwrap()
        );
        assert!(
            !storage
                .set_learning_evidence_excluded(&other.id, &evidence.event_id, true)
                .unwrap()
        );
        assert!(
            storage
                .daily_learning_analytics(&profile.id, 30, None, 1_704_240_000)
                .unwrap()
                .is_empty()
        );
        assert!(
            storage.list_learning_evidence(&profile.id, 200).unwrap()[0]
                .excluded_at
                .is_some()
        );
        assert!(
            storage
                .set_learning_evidence_excluded(&profile.id, &evidence.event_id, false)
                .unwrap()
        );
        assert_eq!(
            storage
                .daily_learning_analytics(&profile.id, 30, None, 1_704_240_000)
                .unwrap()[0]
                .answers,
            1
        );
        let goal = storage
            .set_daily_review_goal(&profile.id, 12, 1_704_240_000)
            .unwrap();
        assert_eq!(goal.target, 12);
        assert!(storage.daily_review_goal(&other.id).unwrap().is_none());
        assert!(
            storage
                .set_daily_review_goal(&profile.id, 0, 1_704_240_000)
                .is_err()
        );
        storage.delete_learner_profile(&profile.id).unwrap();
        assert!(storage.daily_review_goal(&profile.id).unwrap().is_none());
    }

    #[test]
    fn learning_projection_is_idempotent_dimensioned_and_ignores_passive_exposure() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "profile-a".into(),
            name: "Estudante".into(),
            created_at: 0,
        };
        let other_profile = LearnerProfile {
            id: "profile-b".into(),
            name: "Outro".into(),
            created_at: 0,
        };
        storage.create_learner_profile(&profile).unwrap();
        storage.create_learner_profile(&other_profile).unwrap();
        let bridge = LearningItemKey {
            item_type: "lexeme".into(),
            lemma: "はし".into(),
            reading: Some("はし".into()),
            sense_key: Some("bridge".into()),
        };
        let chopsticks = LearningItemKey {
            sense_key: Some("chopsticks".into()),
            ..bridge.clone()
        };
        let exposure = LearningEvidence {
            event_id: "event-exposure".into(),
            profile_id: profile.id.clone(),
            item: bridge.clone(),
            dimension: KnowledgeDimension::Meaning,
            event_type: "exposure".into(),
            correct: None,
            game_sha256: None,
            dialog_id: None,
            occurred_at: 1,
        };
        assert!(storage.record_learning_evidence(&exposure).unwrap());
        assert!(!storage.record_learning_evidence(&exposure).unwrap());
        let unknown = storage.learning_estimates(&profile.id).unwrap();
        assert_eq!(
            unknown
                .iter()
                .find(|e| e.dimension == KnowledgeDimension::Meaning)
                .unwrap()
                .status,
            "unknown"
        );
        for index in 0..3 {
            let evidence = LearningEvidence {
                event_id: format!("answer-{index}"),
                profile_id: profile.id.clone(),
                item: bridge.clone(),
                dimension: KnowledgeDimension::Meaning,
                event_type: "review".into(),
                correct: Some(true),
                game_sha256: None,
                dialog_id: None,
                occurred_at: 10 + index,
            };
            storage.record_learning_evidence(&evidence).unwrap();
        }
        for index in 0..3 {
            let evidence = LearningEvidence {
                event_id: format!("wrong-{index}"),
                profile_id: profile.id.clone(),
                item: chopsticks.clone(),
                dimension: KnowledgeDimension::Meaning,
                event_type: "answer".into(),
                correct: Some(false),
                game_sha256: None,
                dialog_id: None,
                occurred_at: 20 + index,
            };
            storage.record_learning_evidence(&evidence).unwrap();
        }
        let estimates = storage.learning_estimates(&profile.id).unwrap();
        assert_eq!(estimates.len(), 12);
        assert_eq!(
            estimates
                .iter()
                .find(|e| e.item.sense_key.as_deref() == Some("bridge")
                    && e.dimension == KnowledgeDimension::Meaning)
                .unwrap()
                .status,
            "consolidated"
        );
        assert!(
            storage
                .set_learning_evidence_excluded(&profile.id, "answer-0", true)
                .unwrap()
        );
        let recomputed = storage.learning_estimates(&profile.id).unwrap();
        assert_eq!(
            recomputed
                .iter()
                .find(
                    |estimate| estimate.item.sense_key.as_deref() == Some("bridge")
                        && estimate.dimension == KnowledgeDimension::Meaning
                )
                .unwrap()
                .status,
            "studying"
        );
        assert!(
            storage
                .set_learning_evidence_excluded(&profile.id, "answer-0", false)
                .unwrap()
        );
        assert_eq!(
            estimates
                .iter()
                .find(|e| e.item.sense_key.as_deref() == Some("chopsticks")
                    && e.dimension == KnowledgeDimension::Meaning)
                .unwrap()
                .status,
            "studying"
        );
        assert!(
            storage
                .learning_estimates(&other_profile.id)
                .unwrap()
                .is_empty()
        );
        assert!(storage.delete_learner_profile(&profile.id).unwrap());
        assert!(storage.learning_estimates(&profile.id).unwrap().is_empty());
    }

    #[test]
    fn schema_fifteen_migrates_to_vocabulary_objective_and_preserves_attempts() {
        let connection = Connection::open_in_memory().unwrap();
        connection.execute_batch(
            "CREATE TABLE games (sha256 TEXT PRIMARY KEY);
             CREATE TABLE dialogs (id INTEGER PRIMARY KEY);
             CREATE TABLE learner_profiles (id TEXT PRIMARY KEY);
             CREATE TABLE learning_events (event_id TEXT PRIMARY KEY);
             CREATE TABLE study_attempts (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening','sentence-builder')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             INSERT INTO learner_profiles VALUES ('profile');
             INSERT INTO learning_events VALUES ('event');
             INSERT INTO study_attempts VALUES ('event','profile','sentence-builder','x',1,'{}','{}','lexeme','x','',printf('%064d',0),1,1);
             PRAGMA user_version=15;",
        ).unwrap();
        migrate(&connection).unwrap();
        let (version, objective): (i64, String) = connection.query_row(
            "SELECT (SELECT user_version FROM pragma_user_version), objective FROM study_attempts WHERE event_id='event'",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        ).unwrap();
        let table_sql: String = connection
            .query_row(
                "SELECT sql FROM sqlite_master WHERE type='table' AND name='study_attempts'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(version, 26);
        assert_eq!(objective, "sentence-builder");
        assert!(table_sql.contains("vocabulary-meaning"));
    }

    #[test]
    fn kanji_handwriting_attempts_are_optional_profile_scoped_and_deletable() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "handwriting-profile".into(),
            name: "Escrita".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&profile).unwrap();
        let other = LearnerProfile {
            id: "handwriting-other".into(),
            name: "Outro".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&other).unwrap();
        let attempt = KanjiHandwritingAttemptInput {
            profile_id: profile.id.clone(),
            literal: "\u{65E5}".into(),
            dataset_release: "r20260714".into(),
            strokes: vec![vec![
                NormalizedStrokePoint { x: 0.1, y: 0.2 },
                NormalizedStrokePoint { x: 0.9, y: 0.8 },
            ]],
            feedback_status: "unknown".into(),
            created_at: 10,
        };
        let attempt_id = storage.save_kanji_handwriting_attempt(&attempt).unwrap();
        let writing_evidence = storage
            .list_learning_evidence(&profile.id, 20)
            .unwrap()
            .into_iter()
            .find(|event| event.dimension == KnowledgeDimension::Writing)
            .unwrap();
        assert_eq!(writing_evidence.item.lemma, "\u{65E5}");
        assert_eq!(writing_evidence.event_type, "exposure");
        assert_eq!(writing_evidence.correct, None);
        let writing_estimate = storage
            .learning_estimates(&profile.id)
            .unwrap()
            .into_iter()
            .find(|estimate| estimate.dimension == KnowledgeDimension::Writing)
            .unwrap();
        assert_eq!(writing_estimate.evidence_count, 1);
        assert_eq!(writing_estimate.correct_count, 0);
        assert_eq!(writing_estimate.status, "studying");
        let listed = storage
            .list_kanji_handwriting_attempts(&profile.id, "\u{65E5}", 20)
            .unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, attempt_id);
        assert_eq!(listed[0].strokes, attempt.strokes);
        assert!(
            storage
                .list_kanji_handwriting_attempts(&other.id, "\u{65E5}", 20)
                .unwrap()
                .is_empty()
        );
        assert!(
            !storage
                .delete_kanji_handwriting_attempt(&other.id, attempt_id)
                .unwrap()
        );
        let mut invalid = attempt.clone();
        invalid.strokes[0][1].x = f64::NAN;
        assert!(storage.save_kanji_handwriting_attempt(&invalid).is_err());
        let mut invalid_literal = attempt.clone();
        invalid_literal.literal = ".".into();
        assert!(
            storage
                .save_kanji_handwriting_attempt(&invalid_literal)
                .is_err()
        );
        assert!(
            storage
                .delete_kanji_handwriting_attempt(&profile.id, attempt_id)
                .unwrap()
        );
        assert!(
            storage
                .list_learning_evidence(&profile.id, 20)
                .unwrap()
                .iter()
                .all(|event| event.dimension != KnowledgeDimension::Writing)
        );
        assert!(
            !storage
                .delete_kanji_handwriting_attempt(&profile.id, attempt_id)
                .unwrap()
        );
        let cascade_id = storage.save_kanji_handwriting_attempt(&attempt).unwrap();
        assert!(storage.delete_learner_profile(&profile.id).unwrap());
        assert!(
            storage
                .list_kanji_handwriting_attempts(&profile.id, "\u{65E5}", 20)
                .unwrap()
                .is_empty()
        );
        assert!(
            !storage
                .delete_kanji_handwriting_attempt(&profile.id, cascade_id)
                .unwrap()
        );
    }

    #[test]
    fn schema_sixteen_migrates_to_local_capture_and_handwriting_storage() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE learner_profiles (id TEXT PRIMARY KEY); PRAGMA user_version=16;",
            )
            .unwrap();
        migrate(&connection).unwrap();
        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let table_exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='kanji_handwriting_attempts')",
            [], |row| row.get(0),
        ).unwrap();
        let captures_table_exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='reading_captures')",
            [], |row| row.get(0),
        ).unwrap();
        assert_eq!(version, 26);
        assert!(table_exists);
        assert!(captures_table_exists);
    }

    #[test]
    fn reading_captures_are_explicit_profile_scoped_and_deletable() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "reader-one".into(),
            name: "Reader one".into(),
            created_at: 1,
        };
        let other = LearnerProfile {
            id: "reader-two".into(),
            name: "Reader two".into(),
            created_at: 2,
        };
        storage.create_learner_profile(&profile).unwrap();
        storage.create_learner_profile(&other).unwrap();
        let input = ReadingCaptureInput {
            profile_id: profile.id.clone(),
            source_kind: "local-text".into(),
            content_hash: "a".repeat(64),
            display_name: "lesson.txt".into(),
            text_snapshot: "明日までに準備しとく。".into(),
            created_at: 100,
        };

        let id = storage.save_reading_capture(&input).unwrap();

        let captures = storage.list_reading_captures(&profile.id, 20).unwrap();
        assert_eq!(captures.len(), 1);
        assert_eq!(captures[0].id, id);
        assert_eq!(captures[0].text_snapshot, input.text_snapshot);
        assert!(
            storage
                .list_reading_captures(&other.id, 20)
                .unwrap()
                .is_empty()
        );
        assert!(!storage.delete_reading_capture(&other.id, id).unwrap());
        assert!(storage.delete_reading_capture(&profile.id, id).unwrap());
        assert!(
            storage
                .list_reading_captures(&profile.id, 20)
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn reading_positions_upsert_and_remain_profile_scoped() {
        let storage = AppStorage::in_memory().unwrap();
        let first = LearnerProfile {
            id: "position-one".into(),
            name: "One".into(),
            created_at: 1,
        };
        let second = LearnerProfile {
            id: "position-two".into(),
            name: "Two".into(),
            created_at: 2,
        };
        storage.create_learner_profile(&first).unwrap();
        storage.create_learner_profile(&second).unwrap();
        let mut position = ReadingPositionInput {
            profile_id: first.id.clone(),
            edition_hash: "b".repeat(64),
            page_index: 3,
            direction: "rtl".into(),
            zoom_percent: 125,
            updated_at: 10,
        };
        storage.save_reading_position(&position).unwrap();
        assert_eq!(
            storage
                .get_reading_position(&first.id, &position.edition_hash)
                .unwrap()
                .unwrap()
                .page_index,
            3
        );
        assert!(
            storage
                .get_reading_position(&second.id, &position.edition_hash)
                .unwrap()
                .is_none()
        );
        position.page_index = 4;
        position.direction = "ltr".into();
        position.zoom_percent = 150;
        position.updated_at = 11;
        storage.save_reading_position(&position).unwrap();
        let saved = storage
            .get_reading_position(&first.id, &position.edition_hash)
            .unwrap()
            .unwrap();
        assert_eq!(saved.page_index, 4);
        assert_eq!(saved.direction, "ltr");
        assert_eq!(saved.zoom_percent, 150);
        assert_eq!(saved.updated_at, 11);

        position.page_index = 50;
        assert!(storage.save_reading_position(&position).is_err());
    }

    #[test]
    fn reading_position_migration_adds_scoped_position_table() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE learner_profiles (id TEXT PRIMARY KEY); PRAGMA user_version=18;",
            )
            .unwrap();
        migrate(&connection).unwrap();
        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let table_exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='reading_positions')",
            [],
            |row| row.get(0),
        ).unwrap();
        assert_eq!(version, 26);
        assert!(table_exists);
    }

    #[test]
    fn reading_capture_migration_adds_profile_history_table() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE learner_profiles (id TEXT PRIMARY KEY); PRAGMA user_version=17;",
            )
            .unwrap();

        migrate(&connection).unwrap();

        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let table_exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='reading_captures')",
            [], |row| row.get(0),
        ).unwrap();
        assert_eq!(version, 26);
        assert!(table_exists);
    }

    #[test]
    fn study_attempt_is_snapshotted_idempotent_and_projected_to_knowledge() {
        let storage = AppStorage::in_memory().unwrap();
        let game = identity();
        storage
            .register_game(&game, Path::new("homebrew.gb"))
            .unwrap();
        let dialog_id = storage
            .save_dialog(
                &game.sha256,
                "明日までに準備しとく。",
                "明日までに準備しとく。",
                "fixture",
            )
            .unwrap();
        storage
            .update_dialog_correction(dialog_id, "明日までに準備しとく。")
            .unwrap();
        let profile = LearnerProfile {
            id: "study-attempt-profile".into(),
            name: "Tentativas".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&profile).unwrap();
        let glossary_entry = GlossaryEntry {
            id: 0,
            game_sha256: Some(game.sha256.clone()),
            source_term: "\u{6E96}\u{5099}".into(),
            reading: Some("\u{30B8}\u{30E5}\u{30F3}\u{30D3}".into()),
            preferred_translation: "prepara\u{00e7}\u{00e3}o".into(),
            aliases: vec!["preparo".into()],
            note: None,
            exclude_from_review: false,
            updated_at: 1,
        };
        let glossary_id = storage.upsert_glossary_entry(&glossary_entry).unwrap();
        let exercise_snapshot = format!(
            r#"{{"prompt":"明日までに＿＿＿しとく。","target":{{"surface":"準備","lemma":"準備","reading":"ジュンビ"}},"template":{{"objective":"kanji-reading","version":"kotobaboy-study-exercise-v1","source":{{"dialogId":{dialog_id},"gameSha256":"{}","correctedText":"明日までに準備しとく。"}},"rubric":{{"method":"exact-nfc-trim","acceptedAnswers":["ジュンビ","じゅんび"]}}}}}}"#,
            game.sha256
        );
        let rubric_snapshot =
            r#"{"method":"exact-nfc-trim","acceptedAnswers":["ジュンビ","じゅんび"]}"#.to_owned();
        let attempt = StudyAttemptInput {
            event_id: "study-reading-attempt-1".into(),
            profile_id: profile.id.clone(),
            objective: "kanji-reading".into(),
            answer: "じゅんび".into(),
            correct: true,
            exercise_snapshot,
            rubric_snapshot,
            item: LearningItemKey {
                item_type: "lexeme".into(),
                lemma: "準備".into(),
                reading: Some("ジュンビ".into()),
                sense_key: None,
            },
            game_sha256: game.sha256.clone(),
            dialog_id,
            source_text: "明日までに準備しとく。".into(),
            occurred_at: 100,
        };

        assert!(storage.record_study_attempt(&attempt).unwrap());
        assert!(!storage.record_study_attempt(&attempt).unwrap());
        let mut conflicting_retry = attempt.clone();
        conflicting_retry.answer = "じゅんぴ".into();
        conflicting_retry.correct = false;
        assert!(storage.record_study_attempt(&conflicting_retry).is_err());
        let mut forged_result = attempt.clone();
        forged_result.event_id = "study-reading-forged-result".into();
        forged_result.correct = false;
        assert!(storage.record_study_attempt(&forged_result).is_err());
        let mut incorrect_answer = attempt.clone();
        incorrect_answer.event_id = "study-reading-attempt-2".into();
        incorrect_answer.answer = "じゅんぴ".into();
        incorrect_answer.correct = false;
        assert!(storage.record_study_attempt(&incorrect_answer).unwrap());
        let mut listening_attempt = attempt.clone();
        listening_attempt.event_id = "study-listening-attempt-1".into();
        listening_attempt.objective = "audio-listening".into();
        listening_attempt.exercise_snapshot = attempt
            .exercise_snapshot
            .replace("kanji-reading", "audio-listening")
            .replace(
                "明日までに＿＿＿しとく。",
                "Ouça a palavra em japonês e escreva a leitura em kana.",
            );
        assert!(storage.record_study_attempt(&listening_attempt).unwrap());
        let mut builder_attempt = attempt.clone();
        builder_attempt.event_id = "study-sentence-builder-attempt-1".into();
        builder_attempt.objective = "sentence-builder".into();
        builder_attempt.answer = attempt.source_text.clone();
        let mut builder_snapshot: serde_json::Value =
            serde_json::from_str(&attempt.exercise_snapshot).unwrap();
        builder_snapshot["prompt"] =
            serde_json::json!("Reordene os blocos para reconstruir a frase revisada.");
        builder_snapshot["template"]["objective"] = serde_json::json!("sentence-builder");
        let builder_rubric = serde_json::json!({
            "method": "exact-nfc-trim",
            "acceptedAnswers": [attempt.source_text.clone()],
            "description": "Aceita a ordem exata da frase revisada, após trim externo e NFC."
        });
        builder_snapshot["template"]["rubric"] = builder_rubric.clone();
        builder_snapshot["target"]["startUtf16"] = serde_json::json!(5);
        builder_snapshot["builderPieces"] = serde_json::json!([
            { "id": "0", "text": "明日までに" },
            { "id": "5", "text": "準備しとく。" }
        ]);
        builder_attempt.exercise_snapshot = serde_json::to_string(&builder_snapshot).unwrap();
        builder_attempt.rubric_snapshot = serde_json::to_string(&builder_rubric).unwrap();
        assert!(storage.record_study_attempt(&builder_attempt).unwrap());
        let mut malformed_builder = builder_attempt.clone();
        malformed_builder.event_id = "study-sentence-builder-malformed".into();
        let mut malformed_snapshot: serde_json::Value =
            serde_json::from_str(&malformed_builder.exercise_snapshot).unwrap();
        malformed_snapshot["builderPieces"][0]["text"] = serde_json::json!("spoof");
        malformed_builder.exercise_snapshot = serde_json::to_string(&malformed_snapshot).unwrap();
        assert!(storage.record_study_attempt(&malformed_builder).is_err());
        let mut vocabulary_attempt = attempt.clone();
        vocabulary_attempt.event_id = "study-vocabulary-attempt-1".into();
        vocabulary_attempt.objective = "vocabulary-meaning".into();
        vocabulary_attempt.answer = "preparo".into();
        vocabulary_attempt.correct = true;
        let mut vocabulary_snapshot: serde_json::Value =
            serde_json::from_str(&attempt.exercise_snapshot).unwrap();
        vocabulary_snapshot["prompt"] = serde_json::json!(
            "Escreva o significado salvo no gloss\u{00e1}rio para: \u{6E96}\u{5099}"
        );
        vocabulary_snapshot["template"]["objective"] = serde_json::json!("vocabulary-meaning");
        let vocabulary_rubric = serde_json::json!({
            "method": "exact-nfc-trim",
            "acceptedAnswers": ["prepara\u{00e7}\u{00e3}o", "preparo"],
            "description": "Resposta curada pelo usu\u{00e1}rio"
        });
        vocabulary_snapshot["template"]["rubric"] = vocabulary_rubric.clone();
        vocabulary_snapshot["vocabularyGlossary"] = serde_json::json!({
            "id": glossary_id,
            "gameSha256": game.sha256,
            "sourceTerm": "\u{6E96}\u{5099}",
            "preferredTranslation": "prepara\u{00e7}\u{00e3}o",
            "aliases": ["preparo"],
            "excludeFromReview": false
        });
        vocabulary_attempt.exercise_snapshot = serde_json::to_string(&vocabulary_snapshot).unwrap();
        vocabulary_attempt.rubric_snapshot = serde_json::to_string(&vocabulary_rubric).unwrap();
        assert!(storage.record_study_attempt(&vocabulary_attempt).unwrap());
        let mut forged_glossary = vocabulary_attempt.clone();
        forged_glossary.event_id = "study-vocabulary-forged-glossary".into();
        let mut forged_snapshot: serde_json::Value =
            serde_json::from_str(&forged_glossary.exercise_snapshot).unwrap();
        forged_snapshot["vocabularyGlossary"]["preferredTranslation"] = serde_json::json!("forged");
        forged_glossary.exercise_snapshot = serde_json::to_string(&forged_snapshot).unwrap();
        assert!(storage.record_study_attempt(&forged_glossary).is_err());
        let attempts = storage.list_study_attempts(&profile.id, 20).unwrap();
        assert_eq!(attempts.len(), 5);
        let saved_correct = attempts
            .iter()
            .find(|saved| saved.event_id == attempt.event_id)
            .unwrap();
        assert_eq!(saved_correct.answer, "じゅんび");
        assert_eq!(saved_correct.rubric_snapshot, attempt.rubric_snapshot);
        assert_eq!(saved_correct.exercise_snapshot, attempt.exercise_snapshot);
        let estimates = storage.learning_estimates(&profile.id).unwrap();
        let reading = estimates
            .iter()
            .find(|estimate| estimate.dimension == KnowledgeDimension::Reading)
            .unwrap();
        assert_eq!(reading.evidence_count, 3);
        assert_eq!(reading.correct_count, 2);
        let meaning = estimates
            .iter()
            .find(|estimate| estimate.dimension == KnowledgeDimension::Meaning)
            .unwrap();
        assert_eq!(meaning.evidence_count, 1);
        assert_eq!(meaning.correct_count, 1);
        let sentence_use = estimates
            .iter()
            .find(|estimate| estimate.dimension == KnowledgeDimension::SentenceUse)
            .unwrap();
        assert_eq!(sentence_use.evidence_count, 1);
        assert_eq!(sentence_use.correct_count, 1);
        assert_eq!(
            storage
                .daily_learning_analytics(&profile.id, 2, None, 86_500)
                .unwrap()[0]
                .answers,
            5
        );
        let other_profile = LearnerProfile {
            id: "study-attempt-other".into(),
            name: "Outro".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&other_profile).unwrap();
        assert!(
            storage
                .list_study_attempts(&other_profile.id, 20)
                .unwrap()
                .is_empty()
        );
        let mut unconfirmed = attempt;
        unconfirmed.event_id = "study-reading-unconfirmed".into();
        unconfirmed.profile_id = other_profile.id.clone();
        unconfirmed.source_text = "Texto diferente".into();
        assert!(storage.record_study_attempt(&unconfirmed).is_err());
        assert!(
            storage
                .list_study_attempts(&other_profile.id, 20)
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn study_cards_deduplicate_and_reviews_append_deterministic_four_grade_events() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "review-profile".into(),
            name: "Revisão local".into(),
            created_at: 100,
        };
        storage.create_learner_profile(&profile).unwrap();
        let card = StudyCardInput {
            profile_id: profile.id.clone(),
            card_type: "phrase".into(),
            front: "今日は早く帰りたい。".into(),
            back: "Hoje quero voltar cedo.".into(),
            source_text: Some("今日は早く帰りたい。".into()),
            game_sha256: None,
            dialog_id: None,
            created_at: 1_000,
        };
        let card_id = storage.save_study_card(&card).unwrap();
        assert_eq!(storage.save_study_card(&card).unwrap(), card_id);
        assert_eq!(
            storage
                .list_due_study_cards(&profile.id, 1_000, 100)
                .unwrap()
                .len(),
            1
        );

        let first = storage
            .review_study_card(&profile.id, card_id, 2, 1_000)
            .unwrap();
        assert_eq!(first.interval_days, 1);
        assert_eq!(first.repetitions, 1);
        assert_eq!(first.due_at, 1_000 + 86_400);
        assert!(
            storage
                .list_due_study_cards(&profile.id, 1_000, 100)
                .unwrap()
                .is_empty()
        );

        let second = storage
            .review_study_card(&profile.id, card_id, 0, first.due_at)
            .unwrap();
        assert_eq!(second.interval_days, 0);
        assert_eq!(second.repetitions, 0);
        assert_eq!(second.due_at, first.due_at + 600);
        let connection = storage.connection.lock().unwrap();
        let history_count: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM study_review_events WHERE card_id=?1",
                [card_id],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(history_count, 2);
    }

    #[test]
    fn study_card_export_listing_is_profile_scoped_and_includes_future_cards() {
        let storage = AppStorage::in_memory().unwrap();
        let first = LearnerProfile {
            id: "export-one".into(),
            name: "One".into(),
            created_at: 1,
        };
        let second = LearnerProfile {
            id: "export-two".into(),
            name: "Two".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&first).unwrap();
        storage.create_learner_profile(&second).unwrap();
        let card = StudyCardInput {
            profile_id: first.id.clone(),
            card_type: "phrase".into(),
            front: "明日までに準備しとく。".into(),
            back: "Vou deixar preparado até amanhã.".into(),
            source_text: None,
            game_sha256: None,
            dialog_id: None,
            created_at: 10,
        };
        let id = storage.save_study_card(&card).unwrap();
        storage.review_study_card(&first.id, id, 3, 10).unwrap();
        storage
            .save_study_card(&StudyCardInput {
                profile_id: second.id.clone(),
                ..card
            })
            .unwrap();

        let exported = storage.list_study_cards(&first.id, 5_000).unwrap();
        assert_eq!(exported.len(), 1);
        assert!(exported[0].due_at > 10);
        assert_eq!(
            storage.list_study_cards(&second.id, 5_000).unwrap().len(),
            1
        );
        assert!(storage.list_study_cards("", 5_000).is_err());
    }

    #[test]
    fn study_card_import_is_atomic_profile_scoped_and_deduplicates() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "import-profile".into(),
            name: "Import".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&profile).unwrap();
        let card = StudyCardInput {
            profile_id: profile.id.clone(),
            card_type: "word".into(),
            front: "明日".into(),
            back: "amanhã".into(),
            source_text: None,
            game_sha256: None,
            dialog_id: None,
            created_at: 10,
        };
        let mut invalid = card.clone();
        invalid.card_type = "unknown".into();
        assert!(
            storage
                .import_study_cards(&[card.clone(), invalid])
                .is_err()
        );
        assert!(
            storage
                .list_study_cards(&profile.id, 10)
                .unwrap()
                .is_empty()
        );
        assert_eq!(
            storage
                .import_study_cards(&[card.clone(), card.clone()])
                .unwrap(),
            1
        );
        assert_eq!(storage.list_study_cards(&profile.id, 10).unwrap().len(), 1);
    }

    #[test]
    fn study_schedule_clamps_ease_and_saturates_timestamp_overflow() {
        let schedule = next_study_schedule(1, 0, 1_300, 0, i64::MAX - 100);
        assert_eq!(schedule.ease_milli, 1_300);
        assert_eq!(schedule.due_at, i64::MAX);
        assert!(matches!(
            schedule.algorithm_version.as_str(),
            "kotobaboy-sm2-4grade-v1"
        ));
    }

    #[test]
    fn timeline_paginates_stable_ties_and_keeps_notes_and_bookmarks_profile_scoped() {
        let storage = AppStorage::in_memory().unwrap();
        let rom = identity();
        storage
            .register_game(&rom, Path::new("homebrew.gb"))
            .unwrap();
        let profile = LearnerProfile {
            id: "timeline-a".into(),
            name: "A".into(),
            created_at: 0,
        };
        let other_profile = LearnerProfile {
            id: "timeline-b".into(),
            name: "B".into(),
            created_at: 0,
        };
        storage.create_learner_profile(&profile).unwrap();
        storage.create_learner_profile(&other_profile).unwrap();
        let dialog_a = storage
            .save_dialog(&rom.sha256, "冒険の記録", "冒険の記録", "fixture")
            .unwrap();
        let dialog_b = storage
            .save_dialog(&rom.sha256, "次の場面", "次の場面", "fixture")
            .unwrap();
        let dialogs = storage.list_dialogs(&rom.sha256).unwrap();
        let source = dialogs.iter().find(|dialog| dialog.id == dialog_a).unwrap();
        let note_id = storage
            .save_personal_note(&PersonalNoteInput {
                id: None,
                profile_id: profile.id.clone(),
                game_sha256: Some(rom.sha256.clone()),
                session_id: Some(source.session_id.clone()),
                dialog_id: Some(dialog_a),
                title: "冒険メモ".into(),
                note: "人物の意図を確認する".into(),
            })
            .unwrap();
        let bookmark_id = storage
            .save_context_bookmark(&ContextBookmarkInput {
                id: None,
                profile_id: profile.id.clone(),
                game_sha256: Some(rom.sha256.clone()),
                session_id: Some(source.session_id.clone()),
                dialog_id: Some(dialog_a),
                title: "分岐前".into(),
                context_text: "セーブ確認前の会話".into(),
            })
            .unwrap();
        storage
            .save_personal_note(&PersonalNoteInput {
                id: None,
                profile_id: other_profile.id.clone(),
                game_sha256: Some(rom.sha256.clone()),
                session_id: Some(source.session_id.clone()),
                dialog_id: Some(dialog_a),
                title: "別プロフィール".into(),
                note: "隔離される".into(),
            })
            .unwrap();
        {
            let connection = storage.connection.lock().unwrap();
            connection
                .execute(
                    "UPDATE dialogs SET captured_at=42 WHERE id IN (?1,?2)",
                    params![dialog_a, dialog_b],
                )
                .unwrap();
            connection
                .execute(
                    "UPDATE personal_notes SET created_at=42,updated_at=42 WHERE id=?1",
                    [note_id],
                )
                .unwrap();
            connection
                .execute(
                    "UPDATE context_bookmarks SET created_at=42 WHERE id=?1",
                    [bookmark_id],
                )
                .unwrap();
        }
        let first_query = timeline_query(Some(&rom.sha256), Some(&profile.id), None, None, None, 2);
        let first = storage.list_adventure_timeline(&first_query).unwrap();
        assert_eq!(first.len(), 2);
        assert!(first[0].event_id > first[1].event_id);
        let last = first.last().unwrap();
        let cursor = TimelineCursor {
            occurred_at: last.occurred_at,
            event_id: last.event_id.clone(),
        };
        let second_query = timeline_query(
            Some(&rom.sha256),
            Some(&profile.id),
            None,
            None,
            Some(cursor),
            10,
        );
        let second = storage.list_adventure_timeline(&second_query).unwrap();
        assert!(
            !second
                .iter()
                .any(|event| first.iter().any(|seen| seen.event_id == event.event_id))
        );
        let complete_page = first.iter().chain(second.iter()).collect::<Vec<_>>();
        assert!(complete_page.iter().any(|event| event.event_type == "note"));
        assert!(
            complete_page
                .iter()
                .any(|event| event.event_type == "bookmark")
        );
        assert!(
            !complete_page
                .iter()
                .any(|event| event.title == "別プロフィール")
        );
        let japanese_query = timeline_query(
            Some(&rom.sha256),
            Some(&profile.id),
            None,
            Some("冒険"),
            None,
            100,
        );
        let japanese_search = storage.list_adventure_timeline(&japanese_query).unwrap();
        assert!(
            japanese_search
                .iter()
                .any(|event| event.event_type == "dialog")
        );
        assert!(storage.remove_personal_note(&profile.id, note_id).unwrap());
        assert!(
            storage
                .remove_context_bookmark(&profile.id, bookmark_id)
                .unwrap()
        );
    }

    #[test]
    fn adventure_sessions_are_atomic_ordered_and_have_explicit_end_events() {
        let storage = AppStorage::in_memory().unwrap();
        let rom = identity();
        storage
            .register_game(&rom, Path::new("homebrew.gb"))
            .unwrap();

        storage
            .rotate_adventure_session(None, "app-1-game-1", &rom.sha256)
            .unwrap();
        storage
            .rotate_adventure_session(Some("app-1-game-1"), "app-1-game-2", &rom.sha256)
            .unwrap();
        assert!(
            storage
                .end_adventure_session("app-1-game-2", "app-closed")
                .unwrap()
        );
        assert!(
            !storage
                .end_adventure_session("app-1-game-2", "app-closed")
                .unwrap()
        );
        {
            let connection = storage.connection.lock().unwrap();
            connection
                .execute(
                    "UPDATE adventure_sessions SET started_at=ended_at WHERE session_id='app-1-game-2'",
                    [],
                )
                .unwrap();
        }

        let events_query = timeline_query(Some(&rom.sha256), None, None, None, None, 100);
        let events = storage.list_adventure_timeline(&events_query).unwrap();
        let session_query = timeline_query(
            Some(&rom.sha256),
            None,
            Some("app-1-game-1"),
            None,
            None,
            100,
        );
        let session_events = storage.list_adventure_timeline(&session_query).unwrap();
        assert!(
            session_events
                .iter()
                .all(|event| event.session_id.as_deref() == Some("app-1-game-1"))
        );
        let sessions = storage
            .list_adventure_sessions(Some(&rom.sha256), 500)
            .unwrap();
        assert_eq!(sessions.len(), 2);
        assert_eq!(sessions[0].session_id, "app-1-game-2");
        assert_eq!(sessions[0].end_reason.as_deref(), Some("app-closed"));
        let starts = events
            .iter()
            .filter(|event| event.event_type == "sessionStarted")
            .collect::<Vec<_>>();
        let ends = events
            .iter()
            .filter(|event| event.event_type == "sessionEnded")
            .collect::<Vec<_>>();
        assert_eq!(starts.len(), 2);
        assert_eq!(ends.len(), 2);
        assert!(
            starts
                .iter()
                .any(|event| event.session_id.as_deref() == Some("app-1-game-1"))
        );
        assert!(ends.iter().any(|event| {
            event.session_id.as_deref() == Some("app-1-game-1") && event.title == "ROM trocada"
        }));
        assert!(ends.iter().any(|event| {
            event.session_id.as_deref() == Some("app-1-game-2")
                && event.title == "Aplicativo fechado"
        }));
        let tied_end = events
            .iter()
            .position(|event| {
                event.event_type == "sessionEnded"
                    && event.session_id.as_deref() == Some("app-1-game-2")
            })
            .unwrap();
        let tied_start = events
            .iter()
            .position(|event| {
                event.event_type == "sessionStarted"
                    && event.session_id.as_deref() == Some("app-1-game-2")
            })
            .unwrap();
        assert!(
            tied_end < tied_start,
            "newest-first ties should show end before start"
        );

        storage.remove_game_with_captures(&rom.sha256).unwrap();
        let mut other_rom = identity();
        other_rom.sha256 = "b".repeat(64);
        storage
            .register_game(&other_rom, Path::new("other-homebrew.gb"))
            .unwrap();
        let other_game_query = timeline_query(Some(&other_rom.sha256), None, None, None, None, 100);
        let other_game_events = storage.list_adventure_timeline(&other_game_query).unwrap();
        assert!(
            !other_game_events
                .iter()
                .any(|event| event.event_type.starts_with("session"))
        );
        assert!(
            storage
                .list_adventure_sessions(Some(&other_rom.sha256), 500)
                .unwrap()
                .is_empty()
        );
        let retained_query = timeline_query(None, None, None, None, None, 100);
        let retained = storage.list_adventure_timeline(&retained_query).unwrap();
        assert_eq!(
            retained
                .iter()
                .filter(|event| event.event_type == "sessionStarted")
                .count(),
            2
        );
        assert!(
            retained
                .iter()
                .filter(|event| event.event_type.starts_with("session"))
                .all(|event| event.game_sha256.is_none())
        );
    }

    #[test]
    fn emulator_events_are_session_scoped_and_omit_media_payloads() {
        let storage = AppStorage::in_memory().unwrap();
        let rom = identity();
        storage
            .register_game(&rom, Path::new("homebrew.gb"))
            .unwrap();
        storage
            .rotate_adventure_session(None, "app-1-game-1", &rom.sha256)
            .unwrap();

        for (event_id, event_type, title, detail) in [
            ("capture-1", "screenshot", "Captura de tela", "160 × 144 px"),
            (
                "save-1",
                "saveState",
                "Estado salvo: Ponto 1",
                "Slot slot-1",
            ),
            (
                "rewind-1",
                "rewind",
                "Estado anterior restaurado",
                "Snapshot em memória",
            ),
        ] {
            storage
                .record_emulator_timeline_event(&EmulatorTimelineEventInput {
                    event_id: event_id.into(),
                    event_type: event_type.into(),
                    game_sha256: rom.sha256.clone(),
                    session_id: "app-1-game-1".into(),
                    title: title.into(),
                    detail: detail.into(),
                })
                .unwrap();
        }

        let events_query = timeline_query(Some(&rom.sha256), None, None, None, None, 100);
        let events = storage.list_adventure_timeline(&events_query).unwrap();
        let emulator_events = events
            .iter()
            .filter(|event| {
                ["screenshot", "saveState", "rewind"].contains(&event.event_type.as_str())
            })
            .collect::<Vec<_>>();
        assert_eq!(emulator_events.len(), 3);
        assert!(emulator_events.iter().all(|event| {
            event.session_id.as_deref() == Some("app-1-game-1")
                && event.profile_id.is_none()
                && event.dialog_id.is_none()
        }));
        assert!(
            storage
                .record_emulator_timeline_event(&EmulatorTimelineEventInput {
                    event_id: "wrong-session".into(),
                    event_type: "rewind".into(),
                    game_sha256: rom.sha256,
                    session_id: "other-session".into(),
                    title: "Retrocesso".into(),
                    detail: String::new(),
                })
                .is_err()
        );
    }

    #[test]
    fn schema_twenty_four_migrates_to_adventure_and_emulator_timeline_events() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE games (sha256 TEXT PRIMARY KEY);
                 PRAGMA user_version=24;",
            )
            .unwrap();
        migrate(&connection).unwrap();
        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let table_exists: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='adventure_sessions')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let emulator_events_exist: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='emulator_timeline_events')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(version, 26);
        assert!(table_exists && emulator_events_exist);
    }

    #[test]
    fn vocabulary_is_deduplicated_and_keeps_source_when_game_is_removed() {
        let storage = AppStorage::in_memory().unwrap();
        let rom = identity();
        storage
            .register_game(&rom, Path::new("homebrew.gb"))
            .unwrap();
        let dialog_id = storage
            .save_dialog(&rom.sha256, "猫が走る", "猫が走る", "fixture-ocr")
            .unwrap();
        let first = storage
            .save_vocabulary(
                &rom.sha256,
                "猫",
                Some("猫"),
                Some("ネコ"),
                "猫が走る",
                Some(dialog_id),
            )
            .unwrap();
        let duplicate = storage
            .save_vocabulary(
                &rom.sha256,
                "猫",
                Some("猫"),
                Some("ネコ"),
                "猫が走る",
                Some(dialog_id),
            )
            .unwrap();
        assert_eq!(first, duplicate);
        assert_eq!(storage.list_vocabulary().unwrap().len(), 1);

        storage.remove_game(&rom.sha256).unwrap();
        let saved = storage.list_vocabulary().unwrap().pop().unwrap();
        assert_eq!(saved.game_sha256, None);
        assert_eq!(saved.source_phrase.as_deref(), Some("猫が走る"));
        assert!(storage.remove_vocabulary(first).unwrap());
        assert!(!storage.remove_vocabulary(first).unwrap());
    }

    #[test]
    fn readonly_language_database_queries_word_and_kanji_payloads() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("language.sqlite3");
        let connection = Connection::open(&path).unwrap();
        connection.execute_batch("CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT); CREATE TABLE words(entry_id TEXT PRIMARY KEY,payload TEXT); CREATE TABLE word_forms(term TEXT,reading TEXT,entry_id TEXT,kind TEXT); CREATE TABLE kanji(literal TEXT PRIMARY KEY,payload TEXT); CREATE TABLE kanji_strokes(literal TEXT PRIMARY KEY,payload TEXT,source_release TEXT);") .unwrap();
        connection
            .execute("INSERT INTO metadata VALUES ('release','fixture-v1')", [])
            .unwrap();
        connection
            .execute(
                "INSERT INTO words VALUES ('1','{\"id\":\"1\",\"sense\":[]}')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO word_forms VALUES ('猫','ねこ','1','kanji')",
                [],
            )
            .unwrap();
        connection
            .execute("INSERT INTO kanji VALUES ('猫','{\"literal\":\"猫\"}')", [])
            .unwrap();
        connection
            .execute(
                "INSERT INTO kanji_strokes VALUES (?1,?2,?3)",
                params!["猫", r#"{"literal":"猫","viewBox":[0.0,0.0,109.0,109.0],"strokeCount":1,"strokes":[{"order":1,"path":"M1 2L3 4","type":""}],"datasetRelease":"r20260714"}"#, "r20260714"],
            )
            .unwrap();
        drop(connection);
        let language = LanguageDatabase::open_optional(&path);
        assert!(language.is_ready());
        assert_eq!(language.release().unwrap().as_deref(), Some("fixture-v1"));
        assert_eq!(language.lookup_words("猫", 10).unwrap().len(), 1);
        assert_eq!(
            language.lookup_kanji("猫").unwrap().unwrap()["literal"],
            "猫"
        );
        let stroke_data = language.lookup_kanji_strokes("猫").unwrap().unwrap();
        assert_eq!(stroke_data.stroke_count, 1);
        assert_eq!(stroke_data.strokes[0].path, "M1 2L3 4");
        assert!(language.lookup_kanji_strokes("猫猫").unwrap().is_none());
    }

    #[test]
    fn readonly_legacy_language_database_gracefully_lacks_stroke_table() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("legacy-language.sqlite3");
        let connection = Connection::open(&path).unwrap();
        connection.execute_batch("CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT); CREATE TABLE kanji(literal TEXT PRIMARY KEY,payload TEXT);").unwrap();
        drop(connection);
        let language = LanguageDatabase::open_optional(&path);
        assert!(language.lookup_kanji_strokes("日").unwrap().is_none());
    }
}
