use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use emulator_contracts::{Platform, RomIdentity};
use rusqlite::{Connection, OptionalExtension, params};
use unicode_normalization::UnicodeNormalization;

mod backup;
mod catalog;
mod dialogue;
mod knowledge;
mod language;
mod learning;
mod migrations;
mod reading;
mod study;
mod timeline;
mod translation;

pub use backup::DatabaseBackupInspection;
pub use catalog::{GameRecord, VocabularyRecord};
pub use dialogue::{
    DialogRecord, GameCorpusDialog, GameCorpusSource, OcrCaptureMetadata, RecentDialogRecord,
    StudyCorrectedSource,
};
pub use knowledge::{
    ContextBundle, DialogSpeakerAssignment, DialogSpeakerAssignmentHistory, KnowledgeAssertion,
    KnowledgeAssertionConflict, KnowledgeAssertionRevision, KnowledgeEntity, SpeakerProfile,
    SpeakerProfileDraft,
};
pub use language::{KanjiStrokeData, KanjiStrokeReference, LanguageDatabase};
pub use learning::{
    AssessmentPolicy, DailyLearningAggregate, DailyReviewGoal, KnowledgeDimension,
    KnowledgeEstimate, KnowledgeProfileArchive, LearnerProfile, LearningDayWindow,
    LearningEvidence, LearningEvidenceRecord, LearningItemKey, LearningProfileSettings,
    LocalDailyLearningAggregate,
};
pub use reading::{ReadingCapture, ReadingCaptureInput, ReadingPosition, ReadingPositionInput};
pub use study::{
    KanjiHandwritingAttempt, KanjiHandwritingAttemptInput, MobileBackupCardInput,
    MobileBackupReviewEventInput, MobileStudyMergeResult, NormalizedStrokePoint, StudyAttempt,
    StudyAttemptInput, StudyCard, StudyCardInput, StudySchedule,
};
pub use timeline::{
    AdventureEvent, AdventureSessionSummary, AdventureTimelineQuery, ContextBookmarkInput,
    EmulatorTimelineEventInput, PersonalNoteInput, TimelineCursor,
};
pub use translation::{GlossaryEntry, TranslationRecord, TranslationRevision};

use migrations::migrate;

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

#[derive(Clone)]
pub struct AppStorage {
    connection: Arc<Mutex<Connection>>,
    database_path: Option<PathBuf>,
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

fn next_study_schedule(
    interval_days: u32,
    repetitions: u32,
    ease_milli: u32,
    grade: u8,
    reviewed_at: i64,
    timezone: chrono_tz::Tz,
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
                study::due_at_after_calendar_days(reviewed_at, days.max(1), timezone),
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
                study::due_at_after_calendar_days(reviewed_at, days, timezone),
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
                study::due_at_after_calendar_days(reviewed_at, days, timezone),
            )
        }
    };
    StudySchedule {
        due_at,
        interval_days: next_interval,
        repetitions: next_repetitions,
        ease_milli: ease,
        algorithm_version: study::STUDY_SCHEDULER_V2.into(),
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
    use chrono::TimeZone as _;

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
        assert_eq!(storage.schema_version().unwrap(), 31);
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
    fn schema_27_adds_frame_sequence_without_changing_existing_dialogs() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("frame-sequence-v27.sqlite3");
        let storage = AppStorage::open(&path).unwrap();
        storage
            .register_game(&identity(), Path::new("C:/games/frame.gb"))
            .unwrap();
        storage
            .save_dialog(&identity().sha256, "旧い会話", "旧い会話", "model")
            .unwrap();
        drop(storage);

        let legacy = Connection::open(&path).unwrap();
        legacy
            .execute_batch(
                "ALTER TABLE dialogs DROP COLUMN frame_sequence; PRAGMA user_version=27;",
            )
            .unwrap();
        drop(legacy);

        let migrated = AppStorage::open(&path).unwrap();
        assert_eq!(migrated.schema_version().unwrap(), 31);
        let dialogs = migrated.list_dialogs(&identity().sha256).unwrap();
        assert_eq!(dialogs.len(), 1);
        assert_eq!(dialogs[0].raw_text, "旧い会話");
        assert_eq!(dialogs[0].frame_sequence, None);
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
        assert_eq!(migrated.schema_version().unwrap(), 31);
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
        assert_eq!(version, 31);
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
        assert_eq!(version, 31);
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
            frame_sequence: Some(118),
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
        assert_eq!(dialog.frame_sequence, Some(118));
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
            frame_sequence: None,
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
            frame_sequence: None,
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
            frame_sequence: None,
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
        assert_eq!(version, 31);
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
        assert_eq!(migrated.schema_version().unwrap(), 31);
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
        assert_eq!(version, 31);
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
        assert_eq!(schema, 31);
        assert_eq!(created_at, 1_704_240_000);
        assert_eq!(format, 1);

        let preview = AppStorage::inspect_database_backup(&backup_path, 31).unwrap();
        assert_eq!(preview.schema_version, 31);
        assert_eq!(preview.supported_schema_version, 31);
        assert_eq!(preview.format_version, 1);
        assert_eq!(preview.created_at, 1_704_240_000);
        assert!(!preview.requires_migration);
    }

    #[test]
    fn backup_inspection_rejects_corrupt_incomplete_and_newer_schema_files() {
        let directory = tempfile::tempdir().unwrap();
        let corrupt_path = directory.path().join("corrupt.kbbackup");
        std::fs::write(&corrupt_path, b"not a sqlite database").unwrap();
        assert!(AppStorage::inspect_database_backup(&corrupt_path, 31).is_err());

        let newer_path = directory.path().join("newer.kbbackup");
        let newer = Connection::open(&newer_path).unwrap();
        newer.execute_batch(
            "CREATE TABLE kotobaboy_backup_manifest (schema_version INTEGER NOT NULL, created_at INTEGER NOT NULL, format_version INTEGER NOT NULL);
             INSERT INTO kotobaboy_backup_manifest VALUES (32, 1, 1);
             PRAGMA user_version=32;",
        ).unwrap();
        drop(newer);
        assert!(matches!(
            AppStorage::inspect_database_backup(&newer_path, 31),
            Err(StorageError::UnsupportedSchema(32))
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
            AppStorage::inspect_database_backup(&incomplete_path, 31),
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
        let rollback = AppStorage::inspect_database_backup(&rollback_path, 31).unwrap();
        assert_eq!(rollback.schema_version, 31);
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
            AppStorage::inspect_database_backup(&backup_path, 31)
                .unwrap()
                .requires_migration
        );

        let active = AppStorage::open(directory.path().join("active.sqlite3")).unwrap();
        active.restore_database_backup(&backup_path).unwrap();
        assert_eq!(active.schema_version().unwrap(), 31);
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
    fn knowledge_profile_archive_round_trips_and_import_is_idempotent() {
        let source = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "archive-profile".into(),
            name: "日本語の学習者".into(),
            created_at: 0,
        };
        source.create_learner_profile(&profile).unwrap();
        let evidence = LearningEvidence {
            event_id: "archive-event".into(),
            profile_id: profile.id.clone(),
            item: LearningItemKey {
                item_type: "lexeme".into(),
                lemma: "猫".into(),
                reading: Some("ねこ".into()),
                sense_key: Some("animal".into()),
            },
            dimension: KnowledgeDimension::Reading,
            event_type: "answer".into(),
            correct: Some(true),
            game_sha256: None,
            dialog_id: None,
            occurred_at: 1_700_000_001,
        };
        source.record_learning_evidence(&evidence).unwrap();
        source
            .set_learning_evidence_excluded(&profile.id, &evidence.event_id, true)
            .unwrap();
        let archive = source.export_knowledge_profile(&profile.id).unwrap();
        assert_eq!(archive.format_version, 1);
        assert_eq!(archive.evidence.len(), 1);
        assert!(archive.evidence[0].excluded_at.is_some());

        let target = AppStorage::in_memory().unwrap();
        assert_eq!(target.import_knowledge_profile(&archive).unwrap(), 1);
        assert_eq!(target.import_knowledge_profile(&archive).unwrap(), 0);
        assert_eq!(
            target.export_knowledge_profile(&profile.id).unwrap(),
            archive
        );
    }

    #[test]
    fn learning_profile_policy_is_validated_persisted_and_recomputes_estimates() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "policy-profile".into(),
            name: "Estudante".into(),
            created_at: 0,
        };
        storage.create_learner_profile(&profile).unwrap();
        assert_eq!(
            storage.learning_profile_settings(&profile.id).unwrap(),
            LearningProfileSettings::default()
        );
        for (event_id, correct, occurred_at) in [
            ("policy-answer-1", true, 1_700_000_001),
            ("policy-answer-2", true, 1_700_000_002),
            ("policy-answer-3", false, 1_700_000_003),
        ] {
            storage
                .record_learning_evidence(&LearningEvidence {
                    event_id: event_id.into(),
                    profile_id: profile.id.clone(),
                    item: LearningItemKey {
                        item_type: "lexeme".into(),
                        lemma: "言葉".into(),
                        reading: Some("ことば".into()),
                        sense_key: None,
                    },
                    dimension: KnowledgeDimension::Meaning,
                    event_type: "answer".into(),
                    correct: Some(correct),
                    game_sha256: None,
                    dialog_id: None,
                    occurred_at,
                })
                .unwrap();
        }
        let default_estimate = storage.learning_estimates(&profile.id).unwrap();
        assert!(default_estimate.iter().any(|estimate| {
            estimate.dimension == KnowledgeDimension::Meaning
                && estimate.status == "recognized"
                && estimate.policy_version == "qualitative-v1"
        }));

        let custom_settings = LearningProfileSettings {
            timezone: "America/Sao_Paulo".into(),
            assessment_policy: AssessmentPolicy {
                version: "qualitative-custom-v1".into(),
                minimum_evidence: 3,
                recognized_threshold_milli: 750,
                consolidated_threshold_milli: 900,
            },
        };
        storage
            .set_learning_profile_settings(&profile.id, &custom_settings)
            .unwrap();
        assert_eq!(
            storage.learning_profile_settings(&profile.id).unwrap(),
            custom_settings
        );
        let custom_estimate = storage.learning_estimates(&profile.id).unwrap();
        assert!(custom_estimate.iter().any(|estimate| {
            estimate.dimension == KnowledgeDimension::Meaning
                && estimate.status == "studying"
                && estimate.policy_version == "qualitative-custom-v1"
        }));

        let mut invalid_settings = custom_settings.clone();
        invalid_settings
            .assessment_policy
            .consolidated_threshold_milli = 700;
        assert!(
            storage
                .set_learning_profile_settings(&profile.id, &invalid_settings)
                .is_err()
        );
        let mut invalid_timezone = custom_settings;
        invalid_timezone.timezone = "Mars/Nowhere".into();
        assert!(
            storage
                .set_learning_profile_settings(&profile.id, &invalid_timezone)
                .is_err()
        );
        assert_eq!(
            storage
                .export_knowledge_profile(&profile.id)
                .unwrap()
                .settings,
            storage.learning_profile_settings(&profile.id).unwrap()
        );
    }

    #[test]
    fn local_learning_analytics_use_explicit_timezone_windows_and_exclude_boundaries() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "local-analytics-profile".into(),
            name: "Estudante".into(),
            created_at: 0,
        };
        storage.create_learner_profile(&profile).unwrap();
        for (event_id, occurred_at, correct) in [
            ("local-window-start", 1_704_153_600, true),
            ("local-window-boundary", 1_704_240_000, false),
        ] {
            storage
                .record_learning_evidence(&LearningEvidence {
                    event_id: event_id.into(),
                    profile_id: profile.id.clone(),
                    item: LearningItemKey {
                        item_type: "lexeme".into(),
                        lemma: "時間".into(),
                        reading: Some("じかん".into()),
                        sense_key: None,
                    },
                    dimension: KnowledgeDimension::Meaning,
                    event_type: "answer".into(),
                    correct: Some(correct),
                    game_sha256: None,
                    dialog_id: None,
                    occurred_at,
                })
                .unwrap();
        }
        let windows = [
            LearningDayWindow {
                local_day: "2024-01-02".into(),
                start_at: 1_704_153_600,
                end_at: 1_704_240_000,
            },
            LearningDayWindow {
                local_day: "2024-01-03".into(),
                start_at: 1_704_240_000,
                end_at: 1_704_326_400,
            },
        ];
        let aggregates = storage
            .daily_learning_analytics_for_windows(&profile.id, None, &windows)
            .unwrap();
        assert_eq!(aggregates.len(), 2);
        assert_eq!(aggregates[0].local_day, "2024-01-02");
        assert_eq!(aggregates[0].answers, 1);
        assert_eq!(aggregates[0].correct_answers, 1);
        assert_eq!(aggregates[1].local_day, "2024-01-03");
        assert_eq!(aggregates[1].answers, 1);
        assert_eq!(aggregates[1].correct_answers, 0);

        let mut invalid = windows;
        invalid[1].start_at += 1;
        assert!(
            storage
                .daily_learning_analytics_for_windows(&profile.id, None, &invalid)
                .is_err()
        );
    }

    #[test]
    fn knowledge_profile_archive_rejects_conflicting_identity_atomically() {
        let source = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "archive-conflict".into(),
            name: "Original".into(),
            created_at: 0,
        };
        source.create_learner_profile(&profile).unwrap();
        let archive = source.export_knowledge_profile(&profile.id).unwrap();
        let target = AppStorage::in_memory().unwrap();
        target
            .create_learner_profile(&LearnerProfile {
                id: profile.id.clone(),
                name: "Outro perfil".into(),
                created_at: 0,
            })
            .unwrap();
        assert!(target.import_knowledge_profile(&archive).is_err());
        assert!(
            target
                .list_learning_evidence(&profile.id, 10)
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn knowledge_profile_archive_rolls_back_new_rows_on_event_collision() {
        let source = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "archive-event-collision".into(),
            name: "Estudante".into(),
            created_at: 0,
        };
        source.create_learner_profile(&profile).unwrap();
        let evidence = LearningEvidence {
            event_id: "collision-event".into(),
            profile_id: profile.id.clone(),
            item: LearningItemKey {
                item_type: "lexeme".into(),
                lemma: "猫".into(),
                reading: Some("ねこ".into()),
                sense_key: None,
            },
            dimension: KnowledgeDimension::Meaning,
            event_type: "selfAssessment".into(),
            correct: Some(true),
            game_sha256: None,
            dialog_id: None,
            occurred_at: 1_700_000_000,
        };
        source.record_learning_evidence(&evidence).unwrap();
        let archive = source.export_knowledge_profile(&profile.id).unwrap();
        let target = AppStorage::in_memory().unwrap();
        target.import_knowledge_profile(&archive).unwrap();

        let mut conflicting = archive.clone();
        let mut new_event = conflicting.evidence[0].clone();
        new_event.event_id = "new-event-before-conflict".into();
        new_event.item.lemma = "鳥".into();
        new_event.occurred_at += 1;
        conflicting.evidence.insert(0, new_event);
        conflicting.evidence[1].item.lemma = "犬".into();

        assert!(target.import_knowledge_profile(&conflicting).is_err());
        let preserved = target.export_knowledge_profile(&profile.id).unwrap();
        assert_eq!(preserved.evidence.len(), 1);
        assert_eq!(preserved.evidence[0].item.lemma, "猫");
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
        assert_eq!(version, 31);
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
        assert_eq!(version, 31);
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
        assert_eq!(version, 31);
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
        assert_eq!(version, 31);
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
        let schedule = next_study_schedule(1, 0, 1_300, 0, i64::MAX - 100, chrono_tz::UTC);
        assert_eq!(schedule.ease_milli, 1_300);
        assert_eq!(schedule.due_at, i64::MAX);
        assert!(matches!(
            schedule.algorithm_version.as_str(),
            "kotobaboy-sm2-4grade-local-day-v2"
        ));
    }

    #[test]
    fn study_schedule_uses_profile_timezone_across_dst_boundaries() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "study-timezone".into(),
            name: "Timezone".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&profile).unwrap();
        let settings = LearningProfileSettings {
            timezone: "America/New_York".into(),
            ..LearningProfileSettings::default()
        };
        storage
            .set_learning_profile_settings(&profile.id, &settings)
            .unwrap();
        let card_id = storage
            .save_study_card(&StudyCardInput {
                profile_id: profile.id.clone(),
                card_type: "word".into(),
                front: "猫".into(),
                back: "gato".into(),
                source_text: None,
                game_sha256: None,
                dialog_id: None,
                created_at: 1,
            })
            .unwrap();

        let timezone = chrono_tz::America::New_York;
        let reviewed_at = timezone
            .with_ymd_and_hms(2025, 3, 8, 12, 0, 0)
            .single()
            .unwrap()
            .timestamp();
        let expected_due_at = timezone
            .with_ymd_and_hms(2025, 3, 9, 12, 0, 0)
            .single()
            .unwrap()
            .timestamp();
        let schedule = storage
            .review_study_card(&profile.id, card_id, 2, reviewed_at)
            .unwrap();

        assert_eq!(schedule.due_at, expected_due_at);
        assert_eq!(schedule.due_at - reviewed_at, 23 * 3_600);
        assert_eq!(
            schedule.algorithm_version,
            "kotobaboy-sm2-4grade-local-day-v2"
        );
        let card = storage.list_study_cards(&profile.id, 10).unwrap().remove(0);
        assert_eq!(card.algorithm_version, schedule.algorithm_version);
    }

    #[test]
    fn study_cards_can_be_suspended_archived_and_restored_without_losing_reviews() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "study-card-lifecycle".into(),
            name: "Study card lifecycle".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&profile).unwrap();
        let card_id = storage
            .save_study_card(&StudyCardInput {
                profile_id: profile.id.clone(),
                card_type: "word".into(),
                front: "日本語".into(),
                back: "japonês".into(),
                source_text: None,
                game_sha256: None,
                dialog_id: None,
                created_at: 1,
            })
            .unwrap();

        assert!(
            storage
                .set_study_card_suspended(&profile.id, card_id, true, 10)
                .unwrap()
        );
        assert!(
            storage
                .list_due_study_cards(&profile.id, 100, 10)
                .unwrap()
                .is_empty()
        );
        assert_eq!(
            storage.list_study_cards(&profile.id, 10).unwrap()[0].suspended_at,
            Some(10)
        );
        assert!(
            storage
                .review_study_card(&profile.id, card_id, 2, 100)
                .is_err()
        );

        assert!(
            storage
                .set_study_card_suspended(&profile.id, card_id, false, 20)
                .unwrap()
        );
        storage
            .review_study_card(&profile.id, card_id, 2, 100)
            .unwrap();
        assert!(
            storage
                .set_study_card_archived(&profile.id, card_id, true, 200)
                .unwrap()
        );
        assert!(
            storage
                .list_due_study_cards(&profile.id, 100_000, 10)
                .unwrap()
                .is_empty()
        );
        assert_eq!(
            storage.list_study_cards(&profile.id, 10).unwrap()[0].archived_at,
            Some(200)
        );
        assert!(
            storage
                .review_study_card(&profile.id, card_id, 3, 300)
                .is_err()
        );
        assert!(
            storage
                .set_study_card_archived(&profile.id, card_id, false, 400)
                .unwrap()
        );
        assert_eq!(
            storage
                .list_due_study_cards(&profile.id, 100_000, 10)
                .unwrap()
                .len(),
            1
        );

        let review_count: i64 = storage
            .connection
            .lock()
            .unwrap()
            .query_row(
                "SELECT COUNT(*) FROM study_review_events WHERE card_id=?1",
                [card_id],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(review_count, 1);
    }

    #[test]
    fn schema_28_migrates_study_card_lifecycle_fields() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "schema-28-profile".into(),
            name: "Schema 28".into(),
            created_at: 1,
        };
        storage.create_learner_profile(&profile).unwrap();
        let card_id = storage
            .save_study_card(&StudyCardInput {
                profile_id: profile.id,
                card_type: "word".into(),
                front: "語彙".into(),
                back: "vocabulário".into(),
                source_text: None,
                game_sha256: None,
                dialog_id: None,
                created_at: 1,
            })
            .unwrap();
        let connection = storage.connection.lock().unwrap();
        connection
            .execute_batch(
                "DROP INDEX study_cards_active_due_idx;
             ALTER TABLE study_cards DROP COLUMN suspended_at;
             ALTER TABLE study_cards DROP COLUMN archived_at;
             PRAGMA user_version=28;",
            )
            .unwrap();
        migrations::migrate(&connection).unwrap();

        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let lifecycle_columns: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM pragma_table_info('study_cards') WHERE name IN ('suspended_at','archived_at')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(version, 31);
        assert_eq!(lifecycle_columns, 2);
        let preserved_card_id: i64 = connection
            .query_row(
                "SELECT id FROM study_cards WHERE front='語彙'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(preserved_card_id, card_id);
    }

    #[test]
    fn study_scheduler_resolves_nonexistent_local_time_after_spring_forward() {
        let timezone = chrono_tz::America::New_York;
        let reviewed_at = timezone
            .with_ymd_and_hms(2025, 3, 8, 2, 30, 0)
            .single()
            .unwrap()
            .timestamp();
        let due_at = study::due_at_after_calendar_days(reviewed_at, 1, timezone);
        let due_local = chrono::DateTime::from_timestamp(due_at, 0)
            .unwrap()
            .with_timezone(&timezone);

        assert_eq!(due_local.to_rfc3339(), "2025-03-09T03:00:00-04:00");
    }

    #[test]
    fn study_scheduler_chooses_first_occurrence_of_ambiguous_fall_back_time() {
        let timezone = chrono_tz::America::New_York;
        let reviewed_at = timezone
            .with_ymd_and_hms(2025, 11, 1, 1, 30, 0)
            .single()
            .unwrap()
            .timestamp();
        let due_at = study::due_at_after_calendar_days(reviewed_at, 1, timezone);
        let due_local = chrono::DateTime::from_timestamp(due_at, 0)
            .unwrap()
            .with_timezone(&timezone);

        assert_eq!(due_local.to_rfc3339(), "2025-11-02T01:30:00-04:00");
    }

    #[test]
    fn study_scheduler_keeps_local_time_after_fall_back_day() {
        let timezone = chrono_tz::America::New_York;
        let reviewed_at = timezone
            .with_ymd_and_hms(2025, 11, 1, 12, 0, 0)
            .single()
            .unwrap()
            .timestamp();
        let due_at = study::due_at_after_calendar_days(reviewed_at, 1, timezone);
        let due_local = chrono::DateTime::from_timestamp(due_at, 0)
            .unwrap()
            .with_timezone(&timezone);

        assert_eq!(due_local.to_rfc3339(), "2025-11-02T12:00:00-05:00");
        assert_eq!(due_at - reviewed_at, 25 * 3_600);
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
                 CREATE TABLE learner_profiles (id TEXT PRIMARY KEY);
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
        let profile_settings_exist: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='learning_profile_settings')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(version, 31);
        assert!(table_exists && emulator_events_exist && profile_settings_exist);
    }

    #[test]
    fn schema_twenty_six_migrates_profile_settings_with_compatible_defaults() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE learner_profiles (id TEXT PRIMARY KEY);
                 INSERT INTO learner_profiles(id) VALUES ('profile-existing');
                 PRAGMA user_version=26;",
            )
            .unwrap();

        migrate(&connection).unwrap();

        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        let (timezone, policy, minimum, recognized, consolidated): (
            String,
            String,
            i64,
            i64,
            i64,
        ) = connection
            .query_row(
                "SELECT timezone, policy_version, minimum_evidence, recognized_threshold_milli, consolidated_threshold_milli FROM learning_profile_settings WHERE profile_id='profile-existing'",
                [],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                    ))
                },
            )
            .unwrap();

        assert_eq!(version, 31);
        assert_eq!(timezone, "UTC");
        assert_eq!(policy, "qualitative-v1");
        assert_eq!((minimum, recognized, consolidated), (3, 500, 800));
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

    #[test]
    fn knowledge_entities_merge_split_conflicts_and_speaker_history_work_atomically() {
        let storage = AppStorage::in_memory().unwrap();
        let game = identity();
        storage
            .register_game(&game, Path::new("C:/games/exp06.gb"))
            .unwrap();
        let dialog_one = storage
            .save_dialog_in_session(
                &game.sha256,
                "私はミカです",
                "私はミカです",
                "fixture",
                None,
                "session-a",
            )
            .unwrap();
        let dialog_two = storage
            .save_dialog_in_session(
                &game.sha256,
                "実はミカは王女だ",
                "実はミカは王女だ",
                "fixture",
                None,
                "session-b",
            )
            .unwrap();

        let src_entity = storage
            .save_knowledge_entity(
                &game.sha256,
                "character",
                "ミカ",
                &["Mika".into(), "SplitHero".into()],
            )
            .unwrap();
        let tgt_entity = storage
            .save_knowledge_entity(&game.sha256, "character", "ミカ・王女", &["Mika".into()])
            .unwrap();

        let assertion_one = storage
            .save_knowledge_assertion(
                src_entity,
                &game.sha256,
                "session-a",
                dialog_one,
                "Mika is a villager",
                "observation",
            )
            .unwrap();
        let assertion_two = storage
            .save_knowledge_assertion(
                tgt_entity,
                &game.sha256,
                "session-b",
                dialog_two,
                "Mika is a princess",
                "humanConfirmed",
            )
            .unwrap();

        let speaker_id = storage
            .save_speaker_profile(
                &game.sha256,
                &SpeakerProfileDraft {
                    entity_id: src_entity,
                    pronouns: Some("私".into()),
                    honorifics: None,
                    formality: Some("polite".into()),
                    contractions: None,
                    dialect: None,
                    recurring_expressions: vec![],
                },
            )
            .unwrap();
        storage
            .assign_dialog_speaker(&game.sha256, dialog_one, Some(speaker_id))
            .unwrap();
        storage
            .assign_dialog_speaker(&game.sha256, dialog_one, None)
            .unwrap();
        let speaker_history = storage
            .list_dialog_speaker_assignment_history(&game.sha256, Some(dialog_one))
            .unwrap();
        assert_eq!(speaker_history.len(), 2);
        assert_eq!(speaker_history[0].new_speaker_profile_id, None);
        assert_eq!(speaker_history[1].new_speaker_profile_id, Some(speaker_id));

        storage
            .assign_dialog_speaker(&game.sha256, dialog_one, Some(speaker_id))
            .unwrap();
        storage
            .merge_knowledge_entities(&game.sha256, src_entity, tgt_entity)
            .unwrap();
        let entities = storage.list_knowledge_entities(&game.sha256).unwrap();
        assert_eq!(entities.len(), 1);
        assert!(entities[0].aliases.contains(&"ミカ".to_string()));
        assert!(entities[0].aliases.contains(&"SplitHero".to_string()));

        let split_id = storage
            .split_knowledge_entity(
                &game.sha256,
                tgt_entity,
                "character",
                "SplitHero",
                &[],
                &[assertion_one],
            )
            .unwrap();
        let entities_after_split = storage.list_knowledge_entities(&game.sha256).unwrap();
        assert_eq!(entities_after_split.len(), 2);
        let original = entities_after_split
            .iter()
            .find(|entity| entity.id == tgt_entity)
            .unwrap();
        assert!(!original.aliases.contains(&"SplitHero".to_string()));
        let assertions = storage.list_knowledge_assertions(&game.sha256).unwrap();
        assert_eq!(
            assertions
                .iter()
                .find(|item| item.id == assertion_one)
                .unwrap()
                .entity_id,
            split_id
        );

        let conflict_id = storage
            .flag_knowledge_assertion_conflict(&game.sha256, assertion_two, assertion_one)
            .unwrap();
        storage
            .resolve_knowledge_assertion_conflict(
                &game.sha256,
                conflict_id,
                Some(assertion_two),
                true,
                "Confirmed by later chapter",
            )
            .unwrap();
        let conflicts = storage
            .list_knowledge_assertion_conflicts(&game.sha256)
            .unwrap();
        assert_eq!(conflicts[0].status, "resolved");
        assert_eq!(conflicts[0].winning_assertion_id, Some(assertion_two));
        let assertions_after_resolve = storage.list_knowledge_assertions(&game.sha256).unwrap();
        assert!(
            assertions_after_resolve
                .iter()
                .find(|item| item.id == assertion_one)
                .unwrap()
                .deleted_at
                .is_some()
        );

        let session_only = storage
            .context_bundle_with_scope(&game.sha256, "session-b", dialog_two, "", 4_000, false)
            .unwrap();
        assert!(session_only.text.contains("Mika is a princess"));
        let all_sessions = storage
            .context_bundle_with_scope(&game.sha256, "session-b", dialog_two, "", 4_000, true)
            .unwrap();
        assert!(all_sessions.text.contains("Mika is a princess"));
    }

    #[test]
    fn knowledge_context_isolates_by_learner_profile_and_filters_branch_id() {
        let storage = AppStorage::in_memory().unwrap();
        let game = identity();
        storage
            .register_game(&game, Path::new("C:/games/isolated.gb"))
            .unwrap();
        let dialog_id = storage
            .save_dialog_in_session(
                &game.sha256,
                "冒険を始める",
                "冒険を始める",
                "fixture",
                None,
                "session-iso",
            )
            .unwrap();

        let entity_a = storage
            .save_knowledge_entity_for_profile("learner-a", &game.sha256, "character", "ヒロ", &[])
            .unwrap();
        let entity_b = storage
            .save_knowledge_entity_for_profile("learner-b", &game.sha256, "character", "ヒロ", &[])
            .unwrap();
        assert_ne!(entity_a, entity_b);

        storage
            .save_knowledge_assertion_for_profile(
                "learner-a",
                "main",
                entity_a,
                &game.sha256,
                "session-iso",
                dialog_id,
                "Main branch hero",
                "observation",
            )
            .unwrap();
        storage
            .save_knowledge_assertion_for_profile(
                "learner-a",
                "branch-1",
                entity_a,
                &game.sha256,
                "session-iso",
                dialog_id,
                "Rewound branch hero",
                "observation",
            )
            .unwrap();

        assert_eq!(
            storage
                .list_knowledge_entities_for_profile("learner-b", &game.sha256)
                .unwrap()
                .len(),
            1
        );
        assert!(
            storage
                .list_knowledge_assertions_for_profile("learner-b", &game.sha256)
                .unwrap()
                .is_empty()
        );

        let branch_only = storage
            .context_bundle_with_profile_and_branch(
                "learner-a",
                Some("branch-1"),
                &game.sha256,
                "session-iso",
                dialog_id,
                "",
                4_000,
                false,
            )
            .unwrap();
        assert!(branch_only.text.contains("Rewound branch hero"));
        assert!(!branch_only.text.contains("Main branch hero"));
    }

    #[test]
    fn mobile_study_backup_merges_linear_chains_idempotently_and_rejects_conflicts() {
        let storage = AppStorage::in_memory().unwrap();
        let profile = LearnerProfile {
            id: "mobile-merge-profile".into(),
            name: "Estudante".into(),
            created_at: 1_704_067_200,
        };
        storage.create_learner_profile(&profile).unwrap();
        let cards = vec![MobileBackupCardInput {
            id: "mob-1".into(),
            card_type: "word".into(),
            front: "猫".into(),
            back: "gato".into(),
            source_text: Some("猫がいる".into()),
        }];
        let events = vec![
            MobileBackupReviewEventInput {
                id: "ev-1".into(),
                card_id: "mob-1".into(),
                parent_event_id: None,
                grade: 2,
                reviewed_at: 1_704_067_200,
            },
            MobileBackupReviewEventInput {
                id: "ev-2".into(),
                card_id: "mob-1".into(),
                parent_event_id: Some("ev-1".into()),
                grade: 3,
                reviewed_at: 1_704_153_600,
            },
        ];

        let first = storage
            .merge_mobile_study_backup(&profile.id, &cards, &events)
            .unwrap();
        assert_eq!(first.cards_created, 1);
        assert_eq!(first.events_applied, 2);
        assert_eq!(first.events_skipped, 0);

        let repeated = storage
            .merge_mobile_study_backup(&profile.id, &cards, &events)
            .unwrap();
        assert_eq!(repeated.cards_created, 0);
        assert_eq!(repeated.events_applied, 0);
        assert_eq!(repeated.events_skipped, 2);

        let conflicting_branch = vec![
            MobileBackupReviewEventInput {
                id: "ev-a".into(),
                card_id: "mob-1".into(),
                parent_event_id: None,
                grade: 2,
                reviewed_at: 1_704_240_000,
            },
            MobileBackupReviewEventInput {
                id: "ev-b".into(),
                card_id: "mob-1".into(),
                parent_event_id: None,
                grade: 3,
                reviewed_at: 1_704_326_400,
            },
        ];
        assert!(
            storage
                .merge_mobile_study_backup(&profile.id, &cards, &conflicting_branch)
                .is_err()
        );

        let older_unrecorded = vec![MobileBackupReviewEventInput {
            id: "ev-old".into(),
            card_id: "mob-1".into(),
            parent_event_id: None,
            grade: 1,
            reviewed_at: 1_704_000_000,
        }];
        assert!(
            storage
                .merge_mobile_study_backup(&profile.id, &cards, &older_unrecorded)
                .is_err()
        );
    }
}
