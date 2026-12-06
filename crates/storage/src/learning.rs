use super::*;

const MAX_KNOWLEDGE_ARCHIVE_EVENTS: usize = 10_000;
const MAX_KNOWLEDGE_ARCHIVE_BYTES: usize = 12 * 1024 * 1024;

struct ExistingKnowledgeEvent {
    profile_id: String,
    item_type: String,
    lemma: String,
    reading: String,
    sense_key: String,
    dimension: Option<String>,
    event_type: Option<String>,
    correct: Option<i64>,
    game_sha256: Option<String>,
    dialog_id: Option<i64>,
    occurred_at: i64,
    excluded_at: Option<i64>,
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
pub struct KnowledgeProfileArchive {
    pub format_version: u16,
    pub profile: LearnerProfile,
    #[serde(default)]
    pub settings: LearningProfileSettings,
    pub evidence: Vec<LearningEvidenceRecord>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningProfileSettings {
    pub timezone: String,
    pub assessment_policy: AssessmentPolicy,
}

impl Default for LearningProfileSettings {
    fn default() -> Self {
        Self {
            timezone: "UTC".into(),
            assessment_policy: AssessmentPolicy::default(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AssessmentPolicy {
    pub version: String,
    pub minimum_evidence: u32,
    pub recognized_threshold_milli: u16,
    pub consolidated_threshold_milli: u16,
}

impl Default for AssessmentPolicy {
    fn default() -> Self {
        Self {
            version: "qualitative-v1".into(),
            minimum_evidence: 3,
            recognized_threshold_milli: 500,
            consolidated_threshold_milli: 800,
        }
    }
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
pub struct LearningDayWindow {
    pub local_day: String,
    pub start_at: i64,
    pub end_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDailyLearningAggregate {
    pub local_day: String,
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

impl AppStorage {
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

    pub fn export_knowledge_profile(
        &self,
        profile_id: &str,
    ) -> Result<KnowledgeProfileArchive, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 {
            return Err(StorageError::InvalidInput("perfil invÃ¡lido"));
        }
        let profiles = self.list_learner_profiles()?;
        let profile = profiles
            .into_iter()
            .find(|profile| profile.id == profile_id)
            .ok_or(StorageError::InvalidInput("perfil nÃ£o encontrado"))?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let event_count: i64 = connection.query_row(
            "SELECT COUNT(*) FROM learning_events WHERE profile_id=?1",
            [profile_id],
            |row| row.get(0),
        )?;
        if usize::try_from(event_count).unwrap_or(usize::MAX) > MAX_KNOWLEDGE_ARCHIVE_EVENTS {
            return Err(StorageError::InvalidInput(
                "perfil excede o limite de 10.000 evidÃªncias para exportaÃ§Ã£o",
            ));
        }
        drop(connection);
        let evidence = self.list_learning_evidence(profile_id, MAX_KNOWLEDGE_ARCHIVE_EVENTS)?;
        let settings = self.learning_profile_settings(profile_id)?;
        let archive = KnowledgeProfileArchive {
            format_version: 1,
            profile,
            settings,
            evidence,
        };
        validate_knowledge_archive_size(&archive)?;
        Ok(archive)
    }

    pub fn import_knowledge_profile(
        &self,
        archive: &KnowledgeProfileArchive,
    ) -> Result<usize, StorageError> {
        if archive.format_version != 1
            || archive.evidence.len() > MAX_KNOWLEDGE_ARCHIVE_EVENTS
            || archive.profile.id.is_empty()
            || archive.profile.id.len() > 64
            || !archive
                .profile
                .id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
            || archive.profile.name.trim().is_empty()
            || archive.profile.name.chars().count() > 80
            || archive.profile.created_at <= 0
            || !valid_learning_profile_settings(&archive.settings)
        {
            return Err(StorageError::InvalidInput(
                "arquivo de perfil invÃ¡lido ou fora dos limites",
            ));
        }
        validate_knowledge_archive_size(archive)?;

        let mut event_ids = HashSet::with_capacity(archive.evidence.len());
        for record in &archive.evidence {
            let evidence = LearningEvidence {
                event_id: record.event_id.clone(),
                profile_id: record.profile_id.clone(),
                item: record.item.clone(),
                dimension: record.dimension,
                event_type: record.event_type.clone(),
                correct: record.correct,
                game_sha256: record.game_sha256.clone(),
                dialog_id: record.dialog_id,
                occurred_at: record.occurred_at,
            };
            validate_learning_evidence(&evidence)?;
            if record.profile_id != archive.profile.id
                || record.excluded_at.is_some_and(|timestamp| timestamp <= 0)
                || !event_ids.insert(&record.event_id)
            {
                return Err(StorageError::InvalidInput(
                    "arquivo contém evidência duplicada ou de outro perfil",
                ));
            }
        }

        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.transaction()?;
        let existing_profile = transaction
            .query_row(
                "SELECT name,created_at FROM learner_profiles WHERE id=?1",
                [&archive.profile.id],
                |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)),
            )
            .optional()?;
        if let Some((name, created_at)) = existing_profile {
            if name != archive.profile.name || created_at != archive.profile.created_at {
                return Err(StorageError::InvalidInput(
                    "o identificador do perfil jÃ¡ pertence a outro perfil",
                ));
            }
        } else {
            let profile_count: i64 =
                transaction.query_row("SELECT COUNT(*) FROM learner_profiles", [], |row| {
                    row.get(0)
                })?;
            if profile_count >= 32 {
                return Err(StorageError::InvalidInput(
                    "o banco jÃ¡ possui o limite de 32 perfis de estudo",
                ));
            }
            transaction.execute(
                "INSERT INTO learner_profiles(id,name,created_at) VALUES(?1,?2,?3)",
                params![
                    archive.profile.id,
                    archive.profile.name,
                    archive.profile.created_at
                ],
            )?;
        }
        write_learning_profile_settings(&transaction, &archive.profile.id, &archive.settings)?;

        let mut imported = 0;
        for record in &archive.evidence {
            transaction.execute(
                "INSERT INTO learning_items(profile_id,item_type,lemma,reading,sense_key) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(profile_id,item_type,lemma,reading,sense_key) DO NOTHING",
                params![archive.profile.id,record.item.item_type,record.item.lemma,record.item.reading.as_deref().unwrap_or(""),record.item.sense_key.as_deref().unwrap_or("")],
            )?;
            let item_id: i64 = transaction.query_row(
                "SELECT id FROM learning_items WHERE profile_id=?1 AND item_type=?2 AND lemma=?3 AND reading=?4 AND sense_key=?5",
                params![archive.profile.id,record.item.item_type,record.item.lemma,record.item.reading.as_deref().unwrap_or(""),record.item.sense_key.as_deref().unwrap_or("")],
                |row| row.get(0),
            )?;
            let existing = transaction
                .query_row(
                    "SELECT e.profile_id,i.item_type,i.lemma,i.reading,i.sense_key,e.dimension,e.event_type,e.correct,e.game_sha256,e.dialog_id,e.occurred_at,e.excluded_at FROM learning_events e JOIN learning_items i ON i.id=e.item_id WHERE e.event_id=?1",
                    [&record.event_id],
                    |row| {
                        Ok(ExistingKnowledgeEvent {
                            profile_id: row.get(0)?,
                            item_type: row.get(1)?,
                            lemma: row.get(2)?,
                            reading: row.get(3)?,
                            sense_key: row.get(4)?,
                            dimension: row.get(5)?,
                            event_type: row.get(6)?,
                            correct: row.get(7)?,
                            game_sha256: row.get(8)?,
                            dialog_id: row.get(9)?,
                            occurred_at: row.get(10)?,
                            excluded_at: row.get(11)?,
                        })
                    },
                )
                .optional()?;
            if let Some(existing) = existing {
                let expected_correct = record.correct.map(i64::from);
                let expected_dimension = dimension_name(record.dimension);
                if existing.profile_id != record.profile_id
                    || existing.item_type != record.item.item_type
                    || existing.lemma != record.item.lemma
                    || existing.reading != record.item.reading.as_deref().unwrap_or("")
                    || existing.sense_key != record.item.sense_key.as_deref().unwrap_or("")
                    || existing.dimension.as_deref() != Some(expected_dimension)
                    || existing.event_type.as_deref() != Some(record.event_type.as_str())
                    || existing.correct != expected_correct
                    || existing.game_sha256 != record.game_sha256
                    || existing.dialog_id != record.dialog_id
                    || existing.occurred_at != record.occurred_at
                    || existing.excluded_at != record.excluded_at
                {
                    return Err(StorageError::InvalidInput(
                        "o arquivo conflita com evidÃªncia local de mesmo identificador",
                    ));
                }
                continue;
            }
            transaction.execute(
                "INSERT INTO learning_events(event_id,profile_id,item_id,dimension,event_type,correct,game_sha256,dialog_id,occurred_at,excluded_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
                params![record.event_id,record.profile_id,item_id,dimension_name(record.dimension),record.event_type,record.correct.map(i64::from),record.game_sha256,record.dialog_id,record.occurred_at,record.excluded_at],
            )?;
            imported += 1;
        }
        transaction.commit()?;
        Ok(imported)
    }

    pub fn learning_profile_settings(
        &self,
        profile_id: &str,
    ) -> Result<LearningProfileSettings, StorageError> {
        if profile_id.is_empty() || profile_id.len() > 64 {
            return Err(StorageError::InvalidInput("perfil invÃ¡lido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let settings = connection
            .query_row(
                "SELECT timezone,policy_version,minimum_evidence,recognized_threshold_milli,consolidated_threshold_milli FROM learning_profile_settings WHERE profile_id=?1",
                [profile_id],
                |row| {
                    Ok(LearningProfileSettings {
                        timezone: row.get(0)?,
                        assessment_policy: AssessmentPolicy {
                            version: row.get(1)?,
                            minimum_evidence: row.get(2)?,
                            recognized_threshold_milli: row.get(3)?,
                            consolidated_threshold_milli: row.get(4)?,
                        },
                    })
                },
            )
            .optional()?;
        if let Some(settings) = settings {
            return Ok(settings);
        }
        let profile_exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM learner_profiles WHERE id=?1)",
            [profile_id],
            |row| row.get(0),
        )?;
        if profile_exists {
            Ok(LearningProfileSettings::default())
        } else {
            Err(StorageError::InvalidInput("perfil nÃ£o encontrado"))
        }
    }

    pub fn set_learning_profile_settings(
        &self,
        profile_id: &str,
        settings: &LearningProfileSettings,
    ) -> Result<(), StorageError> {
        if profile_id.is_empty()
            || profile_id.len() > 64
            || !valid_learning_profile_settings(settings)
        {
            return Err(StorageError::InvalidInput(
                "configuraÃ§Ã£o de aprendizado invÃ¡lida",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO learning_profile_settings(profile_id,timezone,policy_version,minimum_evidence,recognized_threshold_milli,consolidated_threshold_milli,updated_at) VALUES(?1,?2,?3,?4,?5,?6,unixepoch()) ON CONFLICT(profile_id) DO UPDATE SET timezone=excluded.timezone,policy_version=excluded.policy_version,minimum_evidence=excluded.minimum_evidence,recognized_threshold_milli=excluded.recognized_threshold_milli,consolidated_threshold_milli=excluded.consolidated_threshold_milli,updated_at=unixepoch()",
            params![profile_id,settings.timezone,settings.assessment_policy.version,settings.assessment_policy.minimum_evidence,settings.assessment_policy.recognized_threshold_milli,settings.assessment_policy.consolidated_threshold_milli],
        )?;
        Ok(())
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
                i64::try_from(limit.clamp(1, MAX_KNOWLEDGE_ARCHIVE_EVENTS)).unwrap_or(500)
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

    pub fn daily_learning_analytics_for_windows(
        &self,
        profile_id: &str,
        game_sha256: Option<&str>,
        windows: &[LearningDayWindow],
    ) -> Result<Vec<LocalDailyLearningAggregate>, StorageError> {
        if profile_id.is_empty()
            || profile_id.len() > 64
            || windows.is_empty()
            || windows.len() > 365
        {
            return Err(StorageError::InvalidInput(
                "filtro de analytics local invÃ¡lido",
            ));
        }
        if game_sha256.is_some_and(|hash| {
            hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit())
        }) {
            return Err(StorageError::InvalidInput("hash de jogo invÃ¡lido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut event_statement = connection.prepare(
            "SELECT COALESCE(SUM(event_type='exposure'),0),COALESCE(SUM(event_type='lookup'),0),COALESCE(SUM(event_type='reveal'),0),COALESCE(SUM(event_type IN ('answer','review')),0),COALESCE(SUM(event_type IN ('answer','review') AND correct=1),0),COALESCE(SUM(event_type='selfAssessment'),0) FROM learning_events WHERE profile_id=?1 AND excluded_at IS NULL AND occurred_at>=?2 AND occurred_at<?3 AND (?4 IS NULL OR game_sha256=?4)",
        )?;
        let mut review_statement = connection.prepare(
            "SELECT COUNT(*) FROM study_review_events r JOIN study_cards c ON c.id=r.card_id WHERE r.profile_id=?1 AND r.reviewed_at>=?2 AND r.reviewed_at<?3 AND (?4 IS NULL OR c.game_sha256=?4)",
        )?;
        let mut aggregates = Vec::with_capacity(windows.len());
        let mut previous_end = None;
        let mut previous_day = None;
        for window in windows {
            let valid_day = window.local_day.len() == 10
                && window.local_day.bytes().enumerate().all(|(index, byte)| {
                    if index == 4 || index == 7 {
                        byte == b'-'
                    } else {
                        byte.is_ascii_digit()
                    }
                });
            let parsed_day: Option<String> =
                connection.query_row("SELECT date(?1)", [&window.local_day], |row| row.get(0))?;
            if !valid_day
                || parsed_day.as_deref() != Some(window.local_day.as_str())
                || window.start_at <= 0
                || window.end_at <= window.start_at
                || window.end_at - window.start_at > 36 * 60 * 60
                || previous_end.is_some_and(|end| end != window.start_at)
                || previous_day.is_some_and(|day: &str| day >= window.local_day.as_str())
            {
                return Err(StorageError::InvalidInput(
                    "janelas de dia local invÃ¡lidas ou fora de ordem",
                ));
            }
            let (exposures, lookups, reveals, answers, correct_answers, self_assessments): (
                i64,
                i64,
                i64,
                i64,
                i64,
                i64,
            ) = event_statement.query_row(
                params![profile_id, window.start_at, window.end_at, game_sha256],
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
            let reviews: i64 = review_statement.query_row(
                params![profile_id, window.start_at, window.end_at, game_sha256],
                |row| row.get(0),
            )?;
            aggregates.push(LocalDailyLearningAggregate {
                local_day: window.local_day.clone(),
                exposures: bounded_count(exposures),
                lookups: bounded_count(lookups),
                reveals: bounded_count(reveals),
                answers: bounded_count(answers),
                correct_answers: bounded_count(correct_answers),
                self_assessments: bounded_count(self_assessments),
                srs_reviews: bounded_count(reviews),
            });
            previous_end = Some(window.end_at);
            previous_day = Some(window.local_day.as_str());
        }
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
        let policy: AssessmentPolicy = connection
            .query_row(
                "SELECT policy_version,minimum_evidence,recognized_threshold_milli,consolidated_threshold_milli FROM learning_profile_settings WHERE profile_id=?1",
                [profile_id],
                |row| {
                    Ok(AssessmentPolicy {
                        version: row.get(0)?,
                        minimum_evidence: row.get(1)?,
                        recognized_threshold_milli: row.get(2)?,
                        consolidated_threshold_milli: row.get(3)?,
                    })
                },
            )
            .optional()?
            .unwrap_or_default();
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
                } else if evidence_count >= i64::from(policy.minimum_evidence)
                    && correct_count * 1000
                        >= evidence_count * i64::from(policy.consolidated_threshold_milli)
                {
                    "consolidated"
                } else if evidence_count >= i64::from(policy.minimum_evidence)
                    && correct_count * 1000
                        >= evidence_count * i64::from(policy.recognized_threshold_milli)
                {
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
                    policy_version: policy.version.clone(),
                });
            }
        }
        Ok(estimates)
    }
}

fn validate_knowledge_archive_size(archive: &KnowledgeProfileArchive) -> Result<(), StorageError> {
    let serialized = serde_json::to_vec(archive)
        .map_err(|_| StorageError::InvalidInput("arquivo de perfil invÃ¡lido"))?;
    if serialized.len() > MAX_KNOWLEDGE_ARCHIVE_BYTES {
        return Err(StorageError::InvalidInput(
            "arquivo de perfil excede o limite de 12 MiB",
        ));
    }
    Ok(())
}

fn valid_learning_profile_settings(settings: &LearningProfileSettings) -> bool {
    let policy = &settings.assessment_policy;
    let default_policy = AssessmentPolicy::default();
    let is_default = policy.minimum_evidence == default_policy.minimum_evidence
        && policy.recognized_threshold_milli == default_policy.recognized_threshold_milli
        && policy.consolidated_threshold_milli == default_policy.consolidated_threshold_milli;
    let expected_version = if is_default {
        "qualitative-v1"
    } else {
        "qualitative-custom-v1"
    };
    !settings.timezone.trim().is_empty()
        && settings.timezone.len() <= 128
        && settings
            .timezone
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"_+-/".contains(&byte))
        && policy.version == expected_version
        && (1..=100).contains(&policy.minimum_evidence)
        && (1..=1000).contains(&policy.recognized_threshold_milli)
        && (policy.recognized_threshold_milli..=1000).contains(&policy.consolidated_threshold_milli)
}

fn write_learning_profile_settings(
    transaction: &rusqlite::Transaction<'_>,
    profile_id: &str,
    settings: &LearningProfileSettings,
) -> Result<(), StorageError> {
    transaction.execute(
        "INSERT INTO learning_profile_settings(profile_id,timezone,policy_version,minimum_evidence,recognized_threshold_milli,consolidated_threshold_milli,updated_at) VALUES(?1,?2,?3,?4,?5,?6,unixepoch()) ON CONFLICT(profile_id) DO UPDATE SET timezone=excluded.timezone,policy_version=excluded.policy_version,minimum_evidence=excluded.minimum_evidence,recognized_threshold_milli=excluded.recognized_threshold_milli,consolidated_threshold_milli=excluded.consolidated_threshold_milli,updated_at=unixepoch()",
        params![profile_id,settings.timezone,settings.assessment_policy.version,settings.assessment_policy.minimum_evidence,settings.assessment_policy.recognized_threshold_milli,settings.assessment_policy.consolidated_threshold_milli],
    )?;
    Ok(())
}
