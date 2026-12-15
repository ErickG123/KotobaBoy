use super::*;
use chrono::{
    DateTime, Days, Duration as CalendarDuration, LocalResult, NaiveDateTime, TimeZone, Utc,
};
use chrono_tz::Tz;

pub(super) const STUDY_SCHEDULER_V2: &str = "kotobaboy-sm2-4grade-local-day-v2";

pub(super) fn due_at_after_calendar_days(reviewed_at: i64, days: u32, timezone: Tz) -> i64 {
    let seconds = i64::from(days).saturating_mul(86_400);
    let fixed_interval_due_at = reviewed_at.saturating_add(seconds);
    let Some(reviewed_at_utc) = DateTime::<Utc>::from_timestamp(reviewed_at, 0) else {
        return fixed_interval_due_at;
    };
    let reviewed_local = reviewed_at_utc.with_timezone(&timezone);
    let Some(target_local) = reviewed_local
        .naive_local()
        .checked_add_days(Days::new(u64::from(days)))
    else {
        return fixed_interval_due_at;
    };

    resolve_local_timestamp(timezone, target_local).unwrap_or(fixed_interval_due_at)
}

fn resolve_local_timestamp(timezone: Tz, local_time: NaiveDateTime) -> Option<i64> {
    if let Some(timestamp) = single_or_earliest_timestamp(timezone, local_time) {
        return Some(timestamp);
    }

    // If a DST or date-line jump makes this wall time nonexistent, use its first
    // valid minute. The bounded search also covers IANA date skips up to 26 hours.
    for minute in 1..=(26 * 60) {
        let candidate = local_time.checked_add_signed(CalendarDuration::minutes(minute))?;
        if let Some(timestamp) = single_or_earliest_timestamp(timezone, candidate) {
            return Some(timestamp);
        }
    }
    None
}

fn single_or_earliest_timestamp(timezone: Tz, local_time: NaiveDateTime) -> Option<i64> {
    match timezone.from_local_datetime(&local_time) {
        LocalResult::Single(value) => Some(value.timestamp()),
        LocalResult::Ambiguous(first, second) => Some(first.timestamp().min(second.timestamp())),
        LocalResult::None => None,
    }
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
    pub suspended_at: Option<i64>,
    pub archived_at: Option<i64>,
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

impl AppStorage {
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
            "SELECT id, profile_id, card_type, front, back, source_text, game_sha256, dialog_id, due_at, interval_days, repetitions, ease_milli, COALESCE((SELECT algorithm_version FROM study_review_events WHERE card_id=study_cards.id ORDER BY reviewed_at DESC, rowid DESC LIMIT 1), ?4), suspended_at, archived_at FROM study_cards WHERE profile_id=?1 AND suspended_at IS NULL AND archived_at IS NULL AND due_at<=?2 ORDER BY due_at, id LIMIT ?3",
        )?;
        let rows = statement.query_map(
            params![
                profile_id,
                now,
                i64::try_from(limit.clamp(1, 200)).unwrap_or(200),
                STUDY_SCHEDULER_V2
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
                    algorithm_version: row.get(12)?,
                    suspended_at: row.get(13)?,
                    archived_at: row.get(14)?,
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
            "SELECT id, profile_id, card_type, front, back, source_text, game_sha256, dialog_id, due_at, interval_days, repetitions, ease_milli, COALESCE((SELECT algorithm_version FROM study_review_events WHERE card_id=study_cards.id ORDER BY reviewed_at DESC, rowid DESC LIMIT 1), ?3), suspended_at, archived_at FROM study_cards WHERE profile_id=?1 ORDER BY created_at, id LIMIT ?2",
        )?;
        let rows = statement.query_map(
            params![
                profile_id,
                i64::try_from(limit.clamp(1, 5_000)).unwrap_or(5_000),
                STUDY_SCHEDULER_V2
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
                    algorithm_version: row.get(12)?,
                    suspended_at: row.get(13)?,
                    archived_at: row.get(14)?,
                })
            },
        )?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn set_study_card_suspended(
        &self,
        profile_id: &str,
        card_id: i64,
        suspended: bool,
        changed_at: i64,
    ) -> Result<bool, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 || card_id <= 0 || changed_at < 0 {
            return Err(StorageError::InvalidInput("cartão de estudo inválido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let changed = connection.execute(
            "UPDATE study_cards SET suspended_at=CASE WHEN ?1 THEN COALESCE(suspended_at, ?2) ELSE NULL END WHERE id=?3 AND profile_id=?4",
            params![suspended, changed_at, card_id, profile_id],
        )?;
        Ok(changed > 0)
    }

    pub fn set_study_card_archived(
        &self,
        profile_id: &str,
        card_id: i64,
        archived: bool,
        changed_at: i64,
    ) -> Result<bool, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 || card_id <= 0 || changed_at < 0 {
            return Err(StorageError::InvalidInput("cartão de estudo inválido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let changed = connection.execute(
            "UPDATE study_cards SET archived_at=CASE WHEN ?1 THEN COALESCE(archived_at, ?2) ELSE NULL END WHERE id=?3 AND profile_id=?4",
            params![archived, changed_at, card_id, profile_id],
        )?;
        Ok(changed > 0)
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
        let (previous_due, interval_days, repetitions, ease_milli, suspended_at, archived_at): (
            i64,
            u32,
            u32,
            u32,
            Option<i64>,
            Option<i64>,
        ) = transaction.query_row(
            "SELECT due_at, interval_days, repetitions, ease_milli, suspended_at, archived_at FROM study_cards WHERE id=?1 AND profile_id=?2",
            params![card_id, profile_id],
            |row| {
                Ok((
                    row.get(0)?,
                    row.get(1)?,
                    row.get(2)?,
                    row.get(3)?,
                    row.get(4)?,
                    row.get(5)?,
                ))
            },
        )?;
        if suspended_at.is_some() || archived_at.is_some() {
            return Err(StorageError::InvalidInput(
                "cartão suspenso ou arquivado não pode ser revisado",
            ));
        }
        let timezone_name: Option<String> = transaction
            .query_row(
                "SELECT timezone FROM learning_profile_settings WHERE profile_id=?1",
                [profile_id],
                |row| row.get(0),
            )
            .optional()?;
        let timezone = timezone_name
            .unwrap_or_else(|| "UTC".into())
            .parse::<Tz>()
            .map_err(|_| StorageError::InvalidInput("fuso de estudo inválido"))?;
        let schedule = next_study_schedule(
            interval_days,
            repetitions,
            ease_milli,
            grade,
            reviewed_at,
            timezone,
        );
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

    pub fn merge_mobile_study_backup(
        &self,
        profile_id: &str,
        cards: &[MobileBackupCardInput],
        events: &[MobileBackupReviewEventInput],
    ) -> Result<MobileStudyMergeResult, StorageError> {
        if profile_id.is_empty()
            || profile_id.len() > 64
            || cards.len() > 5_000
            || events.len() > 20_000
        {
            return Err(StorageError::InvalidInput(
                "pacote de revisão móvel fora dos limites",
            ));
        }

        let mut card_map = std::collections::HashMap::<&str, &MobileBackupCardInput>::new();
        for card in cards {
            if card.id.trim().is_empty()
                || card.id.len() > 128
                || !matches!(
                    card.card_type.as_str(),
                    "word" | "phrase" | "kanji" | "grammar" | "audio"
                )
                || card.front.trim().is_empty()
                || card.front.chars().count() > 500
                || card.back.trim().is_empty()
                || card.back.chars().count() > 2_000
                || card
                    .source_text
                    .as_deref()
                    .is_some_and(|text| text.chars().count() > 1_000)
            {
                return Err(StorageError::InvalidInput("cartão móvel inválido"));
            }
            card_map.insert(card.id.as_str(), card);
        }

        let mut events_by_card =
            std::collections::HashMap::<&str, Vec<&MobileBackupReviewEventInput>>::new();
        let mut seen_event_ids = std::collections::HashSet::<&str>::new();
        for event in events {
            if event.id.trim().is_empty()
                || event.id.len() > 128
                || !seen_event_ids.insert(event.id.as_str())
                || !card_map.contains_key(event.card_id.as_str())
                || event.grade > 3
                || event.reviewed_at <= 0
            {
                return Err(StorageError::InvalidInput(
                    "evento de revisão móvel inválido",
                ));
            }
            events_by_card
                .entry(event.card_id.as_str())
                .or_default()
                .push(event);
        }

        let mut ordered_chains =
            std::collections::HashMap::<&str, Vec<&MobileBackupReviewEventInput>>::new();
        for (&card_id, card_events) in &events_by_card {
            let mut by_parent =
                std::collections::HashMap::<Option<&str>, &MobileBackupReviewEventInput>::new();
            let ids_in_card: std::collections::HashSet<&str> =
                card_events.iter().map(|event| event.id.as_str()).collect();
            for &event in card_events {
                let parent = event
                    .parent_event_id
                    .as_deref()
                    .filter(|parent_id| ids_in_card.contains(parent_id));
                if by_parent.insert(parent, event).is_some() {
                    return Err(StorageError::InvalidInput(
                        "conflito causal: ramificação concorrente detectada nos eventos móveis",
                    ));
                }
            }
            let mut chain = Vec::with_capacity(card_events.len());
            let mut cursor: Option<&str> = None;
            while let Some(&next_event) = by_parent.get(&cursor) {
                if chain
                    .last()
                    .is_some_and(|prev: &&MobileBackupReviewEventInput| {
                        next_event.reviewed_at < prev.reviewed_at
                    })
                {
                    return Err(StorageError::InvalidInput(
                        "cadeia causal móvel fora de ordem cronológica",
                    ));
                }
                chain.push(next_event);
                cursor = Some(next_event.id.as_str());
            }
            if chain.len() != card_events.len() {
                return Err(StorageError::InvalidInput(
                    "cadeia causal móvel desconexa ou cíclica",
                ));
            }
            ordered_chains.insert(card_id, chain);
        }

        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let profile_exists: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM learner_profiles WHERE id=?1)",
            [profile_id],
            |row| row.get(0),
        )?;
        if !profile_exists {
            return Err(StorageError::InvalidInput("perfil não encontrado"));
        }
        let timezone_name: Option<String> = transaction
            .query_row(
                "SELECT timezone FROM learning_profile_settings WHERE profile_id=?1",
                [profile_id],
                |row| row.get(0),
            )
            .optional()?;
        let timezone = timezone_name
            .unwrap_or_else(|| "UTC".into())
            .parse::<Tz>()
            .map_err(|_| StorageError::InvalidInput("fuso de estudo inválido"))?;

        let mut cards_created = 0usize;
        let mut events_applied = 0usize;
        let mut events_skipped = 0usize;

        for card in cards {
            let existing_id: Option<i64> = transaction
                .query_row(
                    "SELECT id FROM study_cards WHERE profile_id=?1 AND card_type=?2 AND front=?3 AND back=?4",
                    params![profile_id, card.card_type, card.front.trim(), card.back.trim()],
                    |row| row.get(0),
                )
                .optional()?;
            let desktop_card_id = if let Some(id) = existing_id {
                id
            } else {
                transaction.execute(
                    "INSERT INTO study_cards (profile_id, card_type, front, back, source_text, game_sha256, dialog_id, due_at, interval_days, repetitions, ease_milli, created_at) VALUES (?1, ?2, ?3, ?4, ?5, NULL, NULL, unixepoch(), 0, 0, 2500, unixepoch())",
                    params![
                        profile_id,
                        card.card_type,
                        card.front.trim(),
                        card.back.trim(),
                        card.source_text.as_deref()
                    ],
                )?;
                cards_created += 1;
                transaction.last_insert_rowid()
            };

            let Some(chain) = ordered_chains.get(card.id.as_str()) else {
                continue;
            };
            let (
                mut previous_due,
                mut interval_days,
                mut repetitions,
                mut ease_milli,
                suspended_at,
                archived_at,
            ): (i64, u32, u32, u32, Option<i64>, Option<i64>) = transaction.query_row(
                "SELECT due_at, interval_days, repetitions, ease_milli, suspended_at, archived_at FROM study_cards WHERE id=?1 AND profile_id=?2",
                params![desktop_card_id, profile_id],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                        row.get(5)?,
                    ))
                },
            )?;
            if suspended_at.is_some() || archived_at.is_some() {
                return Err(StorageError::InvalidInput(
                    "cartão suspenso ou arquivado no desktop não pode receber revisões móveis",
                ));
            }
            let latest_desktop_review: Option<i64> = transaction
                .query_row(
                    "SELECT MAX(reviewed_at) FROM study_review_events WHERE card_id=?1 AND profile_id=?2",
                    params![desktop_card_id, profile_id],
                    |row| row.get(0),
                )
                .optional()?
                .flatten();

            for event in chain {
                let already_recorded: bool = transaction.query_row(
                    "SELECT EXISTS(SELECT 1 FROM study_review_events WHERE card_id=?1 AND profile_id=?2 AND grade=?3 AND reviewed_at=?4)",
                    params![desktop_card_id, profile_id, event.grade, event.reviewed_at],
                    |row| row.get(0),
                )?;
                if already_recorded {
                    events_skipped += 1;
                    continue;
                }
                if latest_desktop_review.is_some_and(|latest| event.reviewed_at < latest) {
                    return Err(StorageError::InvalidInput(
                        "conflito causal: revisão móvel anterior à última revisão registrada no desktop",
                    ));
                }
                let schedule = next_study_schedule(
                    interval_days,
                    repetitions,
                    ease_milli,
                    event.grade,
                    event.reviewed_at,
                    timezone,
                );
                transaction.execute(
                    "INSERT INTO study_review_events (card_id, profile_id, grade, previous_due_at, due_at, interval_days, repetitions, ease_milli, algorithm_version, reviewed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                    params![
                        desktop_card_id,
                        profile_id,
                        event.grade,
                        previous_due,
                        schedule.due_at,
                        schedule.interval_days,
                        schedule.repetitions,
                        schedule.ease_milli,
                        schedule.algorithm_version,
                        event.reviewed_at
                    ],
                )?;
                transaction.execute(
                    "UPDATE study_cards SET due_at=?1, interval_days=?2, repetitions=?3, ease_milli=?4 WHERE id=?5 AND profile_id=?6",
                    params![
                        schedule.due_at,
                        schedule.interval_days,
                        schedule.repetitions,
                        schedule.ease_milli,
                        desktop_card_id,
                        profile_id
                    ],
                )?;
                previous_due = schedule.due_at;
                interval_days = schedule.interval_days;
                repetitions = schedule.repetitions;
                ease_milli = schedule.ease_milli;
                events_applied += 1;
            }
        }

        transaction.commit()?;
        Ok(MobileStudyMergeResult {
            cards_created,
            events_applied,
            events_skipped,
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileBackupCardInput {
    pub id: String,
    pub card_type: String,
    pub front: String,
    pub back: String,
    pub source_text: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileBackupReviewEventInput {
    pub id: String,
    pub card_id: String,
    pub parent_event_id: Option<String>,
    pub grade: u8,
    pub reviewed_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileStudyMergeResult {
    pub cards_created: usize,
    pub events_applied: usize,
    pub events_skipped: usize,
}
