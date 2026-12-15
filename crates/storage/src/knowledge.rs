use super::*;

fn validate_profile_id(profile_id: &str) -> Result<&str, StorageError> {
    let trimmed = profile_id.trim();
    if trimmed.is_empty() || trimmed.chars().count() > 64 {
        return Err(StorageError::InvalidInput("perfil de aprendiz inválido"));
    }
    Ok(trimmed)
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeEntity {
    pub id: i64,
    pub profile_id: String,
    pub game_sha256: String,
    pub entity_type: String,
    pub canonical_name: String,
    pub aliases: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeAssertion {
    pub id: i64,
    pub profile_id: String,
    pub branch_id: String,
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
    pub profile_id: String,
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

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DialogSpeakerAssignmentHistory {
    pub id: i64,
    pub dialog_id: i64,
    pub previous_speaker_profile_id: Option<i64>,
    pub new_speaker_profile_id: Option<i64>,
    pub changed_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeAssertionConflict {
    pub id: i64,
    pub profile_id: String,
    pub game_sha256: String,
    pub assertion_a_id: i64,
    pub assertion_b_id: i64,
    pub status: String,
    pub winning_assertion_id: Option<i64>,
    pub resolution_note: String,
    pub created_at: i64,
    pub resolved_at: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextBundle {
    pub dialog_ids: Vec<i64>,
    pub text: String,
}

impl AppStorage {
    pub fn save_knowledge_entity(
        &self,
        game_sha256: &str,
        entity_type: &str,
        canonical_name: &str,
        aliases: &[String],
    ) -> Result<i64, StorageError> {
        self.save_knowledge_entity_for_profile(
            "default",
            game_sha256,
            entity_type,
            canonical_name,
            aliases,
        )
    }

    pub fn save_knowledge_entity_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
        entity_type: &str,
        canonical_name: &str,
        aliases: &[String],
    ) -> Result<i64, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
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
            "INSERT INTO knowledge_entities (profile_id, game_sha256, entity_type, canonical_name, aliases, created_at) VALUES (?1, ?2, ?3, ?4, ?5, unixepoch()) ON CONFLICT(profile_id, game_sha256, entity_type, canonical_name) DO UPDATE SET aliases=excluded.aliases",
            params![profile_id, game_sha256, entity_type, canonical_name, aliases_json],
        )?;
        connection.query_row(
            "SELECT id FROM knowledge_entities WHERE profile_id=?1 AND game_sha256=?2 AND entity_type=?3 AND canonical_name=?4",
            params![profile_id, game_sha256, entity_type, canonical_name], |row| row.get(0),
        ).map_err(Into::into)
    }

    pub fn list_knowledge_entities(
        &self,
        game_sha256: &str,
    ) -> Result<Vec<KnowledgeEntity>, StorageError> {
        self.list_knowledge_entities_for_profile("default", game_sha256)
    }

    pub fn list_knowledge_entities_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
    ) -> Result<Vec<KnowledgeEntity>, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare("SELECT id, profile_id, game_sha256, entity_type, canonical_name, aliases FROM knowledge_entities WHERE profile_id=?1 AND game_sha256=?2 ORDER BY canonical_name COLLATE NOCASE LIMIT 500")?;
        let rows = statement.query_map(params![profile_id, game_sha256], |row| {
            let aliases_json: String = row.get(5)?;
            let aliases = serde_json::from_str(&aliases_json).map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(
                    5,
                    rusqlite::types::Type::Text,
                    Box::new(error),
                )
            })?;
            Ok(KnowledgeEntity {
                id: row.get(0)?,
                profile_id: row.get(1)?,
                game_sha256: row.get(2)?,
                entity_type: row.get(3)?,
                canonical_name: row.get(4)?,
                aliases,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn list_knowledge_assertions(
        &self,
        game_sha256: &str,
    ) -> Result<Vec<KnowledgeAssertion>, StorageError> {
        self.list_knowledge_assertions_for_profile("default", game_sha256)
    }

    pub fn list_knowledge_assertions_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
    ) -> Result<Vec<KnowledgeAssertion>, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare("SELECT a.id, a.profile_id, a.branch_id, a.entity_id, a.game_sha256, a.session_id, a.dialog_id, a.statement, a.origin, COALESCE(d.corrected_text,d.raw_text), d.captured_at, a.deleted_at FROM knowledge_assertions a JOIN dialogs d ON d.id=a.dialog_id WHERE a.profile_id=?1 AND a.game_sha256=?2 ORDER BY a.dialog_id DESC, a.id DESC LIMIT 1_000")?;
        let rows = statement.query_map(params![profile_id, game_sha256], |row| {
            Ok(KnowledgeAssertion {
                id: row.get(0)?,
                profile_id: row.get(1)?,
                branch_id: row.get(2)?,
                entity_id: row.get(3)?,
                game_sha256: row.get(4)?,
                session_id: row.get(5)?,
                dialog_id: row.get(6)?,
                statement: row.get(7)?,
                origin: row.get(8)?,
                source_text: row.get(9)?,
                captured_at: row.get(10)?,
                deleted_at: row.get(11)?,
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
        self.list_speaker_profiles_for_profile("default", game_sha256)
    }

    pub fn list_speaker_profiles_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
    ) -> Result<Vec<SpeakerProfile>, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id,profile_id,game_sha256,entity_id,pronouns,honorifics,formality,contractions,dialect,recurring_expressions FROM speaker_profiles WHERE profile_id=?1 AND game_sha256=?2 ORDER BY entity_id LIMIT 500",
        )?;
        let rows = statement.query_map(params![profile_id, game_sha256], |row| {
            let expressions_json: String = row.get(9)?;
            let recurring_expressions =
                serde_json::from_str(&expressions_json).map_err(|error| {
                    rusqlite::Error::FromSqlConversionFailure(
                        9,
                        rusqlite::types::Type::Text,
                        Box::new(error),
                    )
                })?;
            Ok(SpeakerProfile {
                id: row.get(0)?,
                profile_id: row.get(1)?,
                game_sha256: row.get(2)?,
                entity_id: row.get(3)?,
                pronouns: row.get(4)?,
                honorifics: row.get(5)?,
                formality: row.get(6)?,
                contractions: row.get(7)?,
                dialect: row.get(8)?,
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
        self.save_speaker_profile_for_profile("default", game_sha256, draft)
    }

    pub fn save_speaker_profile_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
        draft: &SpeakerProfileDraft,
    ) -> Result<i64, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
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
            "SELECT EXISTS(SELECT 1 FROM knowledge_entities WHERE id=?1 AND profile_id=?2 AND game_sha256=?3 AND entity_type='character')",
            params![draft.entity_id, profile_id, game_sha256], |row| row.get(0),
        )?;
        if !character_matches {
            return Err(StorageError::InvalidInput(
                "o perfil de fala deve pertencer a um personagem do mesmo jogo e perfil",
            ));
        }
        let expressions_json = serde_json::to_string(&draft.recurring_expressions)
            .map_err(|_| StorageError::InvalidInput("expressões recorrentes inválidas"))?;
        connection.execute(
            "INSERT INTO speaker_profiles(profile_id,game_sha256,entity_id,pronouns,honorifics,formality,contractions,dialect,recurring_expressions,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,unixepoch()) ON CONFLICT(profile_id,game_sha256,entity_id) DO UPDATE SET pronouns=excluded.pronouns,honorifics=excluded.honorifics,formality=excluded.formality,contractions=excluded.contractions,dialect=excluded.dialect,recurring_expressions=excluded.recurring_expressions,updated_at=excluded.updated_at",
            params![profile_id, game_sha256, draft.entity_id, draft.pronouns, draft.honorifics, draft.formality, draft.contractions, draft.dialect, expressions_json],
        )?;
        let id = connection.query_row(
            "SELECT id FROM speaker_profiles WHERE profile_id=?1 AND game_sha256=?2 AND entity_id=?3",
            params![profile_id, game_sha256, draft.entity_id],
            |row| row.get(0),
        )?;
        Ok(id)
    }

    pub fn list_dialog_speaker_assignments(
        &self,
        game_sha256: &str,
    ) -> Result<Vec<DialogSpeakerAssignment>, StorageError> {
        self.list_dialog_speaker_assignments_for_profile("default", game_sha256)
    }

    pub fn list_dialog_speaker_assignments_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
    ) -> Result<Vec<DialogSpeakerAssignment>, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT a.dialog_id,a.speaker_profile_id FROM dialog_speaker_assignments a JOIN dialogs d ON d.id=a.dialog_id JOIN speaker_profiles sp ON sp.id=a.speaker_profile_id WHERE d.game_sha256=?1 AND sp.profile_id=?2 ORDER BY a.dialog_id DESC LIMIT 1000",
        )?;
        let rows = statement.query_map(params![game_sha256, profile_id], |row| {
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
        self.assign_dialog_speaker_for_profile(
            "default",
            game_sha256,
            dialog_id,
            speaker_profile_id,
        )
    }

    pub fn assign_dialog_speaker_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
        dialog_id: i64,
        speaker_profile_id: Option<i64>,
    ) -> Result<(), StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
        validate_game_hash(game_sha256)?;
        if dialog_id <= 0 || speaker_profile_id.is_some_and(|id| id <= 0) {
            return Err(StorageError::InvalidInput("atribuição de falante inválida"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.unchecked_transaction()?;
        let dialog_matches: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2)",
            params![dialog_id, game_sha256],
            |row| row.get(0),
        )?;
        if !dialog_matches {
            return Err(StorageError::InvalidInput(
                "o diálogo não pertence a este jogo",
            ));
        }
        let previous_speaker_profile_id: Option<i64> = transaction
            .query_row(
                "SELECT a.speaker_profile_id FROM dialog_speaker_assignments a JOIN speaker_profiles sp ON sp.id=a.speaker_profile_id WHERE a.dialog_id=?1 AND sp.profile_id=?2",
                params![dialog_id, profile_id],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(sp_id) = speaker_profile_id {
            let profile_matches: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM speaker_profiles WHERE id=?1 AND game_sha256=?2 AND profile_id=?3)",
                params![sp_id, game_sha256, profile_id],
                |row| row.get(0),
            )?;
            if !profile_matches {
                return Err(StorageError::InvalidInput(
                    "o perfil de fala não pertence a este jogo e perfil",
                ));
            }
            transaction.execute("INSERT INTO dialog_speaker_assignments(dialog_id,speaker_profile_id,assigned_at) VALUES(?1,?2,unixepoch()) ON CONFLICT(dialog_id) DO UPDATE SET speaker_profile_id=excluded.speaker_profile_id,assigned_at=excluded.assigned_at", params![dialog_id,sp_id])?;
        } else {
            transaction.execute(
                "DELETE FROM dialog_speaker_assignments WHERE dialog_id=?1",
                [dialog_id],
            )?;
        }
        if previous_speaker_profile_id != speaker_profile_id {
            transaction.execute(
                "INSERT INTO dialog_speaker_assignment_history(profile_id,game_sha256,dialog_id,previous_speaker_profile_id,new_speaker_profile_id,changed_at) VALUES(?1,?2,?3,?4,?5,unixepoch())",
                params![profile_id, game_sha256, dialog_id, previous_speaker_profile_id, speaker_profile_id],
            )?;
        }
        transaction.commit()?;
        Ok(())
    }

    pub fn list_dialog_speaker_assignment_history(
        &self,
        game_sha256: &str,
        dialog_id: Option<i64>,
    ) -> Result<Vec<DialogSpeakerAssignmentHistory>, StorageError> {
        self.list_dialog_speaker_assignment_history_for_profile("default", game_sha256, dialog_id)
    }

    pub fn list_dialog_speaker_assignment_history_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
        dialog_id: Option<i64>,
    ) -> Result<Vec<DialogSpeakerAssignmentHistory>, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
        validate_game_hash(game_sha256)?;
        if dialog_id.is_some_and(|id| id <= 0) {
            return Err(StorageError::InvalidInput("diálogo inválido"));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id, dialog_id, previous_speaker_profile_id, new_speaker_profile_id, changed_at FROM dialog_speaker_assignment_history WHERE profile_id=?1 AND game_sha256=?2 AND (?3 IS NULL OR dialog_id=?3) ORDER BY id DESC LIMIT 200",
        )?;
        let rows = statement.query_map(params![profile_id, game_sha256, dialog_id], |row| {
            Ok(DialogSpeakerAssignmentHistory {
                id: row.get(0)?,
                dialog_id: row.get(1)?,
                previous_speaker_profile_id: row.get(2)?,
                new_speaker_profile_id: row.get(3)?,
                changed_at: row.get(4)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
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
        self.save_knowledge_assertion_for_profile(
            "default",
            "main",
            entity_id,
            game_sha256,
            session_id,
            dialog_id,
            statement,
            origin,
        )
    }

    #[allow(clippy::too_many_arguments)]
    pub fn save_knowledge_assertion_for_profile(
        &self,
        profile_id: &str,
        branch_id: &str,
        entity_id: i64,
        game_sha256: &str,
        session_id: &str,
        dialog_id: i64,
        statement: &str,
        origin: &str,
    ) -> Result<i64, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
        let branch_id = branch_id.trim();
        validate_game_hash(game_sha256)?;
        if session_id.is_empty()
            || session_id.len() > 128
            || branch_id.is_empty()
            || branch_id.len() > 64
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
            "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2 AND session_id=?3) AND EXISTS(SELECT 1 FROM knowledge_entities WHERE id=?4 AND game_sha256=?2 AND profile_id=?5)",
            params![dialog_id, game_sha256, session_id, entity_id, profile_id], |row| row.get(0),
        )?;
        if !source_matches {
            return Err(StorageError::InvalidInput(
                "a fonte e a entidade devem pertencer ao mesmo jogo, perfil e sessão",
            ));
        }
        connection.execute(
            "INSERT INTO knowledge_assertions (profile_id, branch_id, entity_id, game_sha256, session_id, dialog_id, statement, origin, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, unixepoch())",
            params![profile_id, branch_id, entity_id, game_sha256, session_id, dialog_id, statement, origin],
        )?;
        Ok(connection.last_insert_rowid())
    }

    pub fn merge_knowledge_entities(
        &self,
        game_sha256: &str,
        source_entity_id: i64,
        target_entity_id: i64,
    ) -> Result<(), StorageError> {
        validate_game_hash(game_sha256)?;
        if source_entity_id <= 0 || target_entity_id <= 0 || source_entity_id == target_entity_id {
            return Err(StorageError::InvalidInput(
                "entidades de mesclagem inválidas",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.unchecked_transaction()?;
        let source: Option<(String, String, String)> = transaction
            .query_row(
                "SELECT entity_type, canonical_name, aliases FROM knowledge_entities WHERE id=?1 AND game_sha256=?2",
                params![source_entity_id, game_sha256],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()?;
        let target: Option<(String, String, String)> = transaction
            .query_row(
                "SELECT entity_type, canonical_name, aliases FROM knowledge_entities WHERE id=?1 AND game_sha256=?2",
                params![target_entity_id, game_sha256],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()?;
        let (
            Some((_, source_name, source_aliases_json)),
            Some((target_type, target_name, target_aliases_json)),
        ) = (source, target)
        else {
            return Err(StorageError::InvalidInput(
                "as entidades devem pertencer ao mesmo jogo",
            ));
        };
        let source_aliases: Vec<String> =
            serde_json::from_str(&source_aliases_json).unwrap_or_default();
        let mut combined_aliases: Vec<String> =
            serde_json::from_str(&target_aliases_json).unwrap_or_default();
        for candidate in std::iter::once(source_name).chain(source_aliases) {
            let trimmed = candidate.trim();
            if !trimmed.is_empty()
                && trimmed != target_name
                && !combined_aliases.iter().any(|existing| existing == trimmed)
                && combined_aliases.len() < 16
            {
                combined_aliases.push(trimmed.to_string());
            }
        }
        let combined_json = serde_json::to_string(&combined_aliases)
            .map_err(|_| StorageError::InvalidInput("aliases inválidos"))?;
        transaction.execute(
            "UPDATE knowledge_entities SET aliases=?1 WHERE id=?2 AND game_sha256=?3",
            params![combined_json, target_entity_id, game_sha256],
        )?;
        transaction.execute(
            "UPDATE knowledge_assertions SET entity_id=?1 WHERE entity_id=?2 AND game_sha256=?3",
            params![target_entity_id, source_entity_id, game_sha256],
        )?;
        let source_speaker_id: Option<i64> = transaction
            .query_row(
                "SELECT id FROM speaker_profiles WHERE entity_id=?1 AND game_sha256=?2",
                params![source_entity_id, game_sha256],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(src_profile_id) = source_speaker_id {
            let target_speaker_id: Option<i64> = transaction
                .query_row(
                    "SELECT id FROM speaker_profiles WHERE entity_id=?1 AND game_sha256=?2",
                    params![target_entity_id, game_sha256],
                    |row| row.get(0),
                )
                .optional()?;
            if let Some(tgt_profile_id) = target_speaker_id {
                transaction.execute(
                    "UPDATE dialog_speaker_assignments SET speaker_profile_id=?1 WHERE speaker_profile_id=?2",
                    params![tgt_profile_id, src_profile_id],
                )?;
                transaction
                    .execute("DELETE FROM speaker_profiles WHERE id=?1", [src_profile_id])?;
            } else if target_type == "character" {
                transaction.execute(
                    "UPDATE speaker_profiles SET entity_id=?1 WHERE id=?2",
                    params![target_entity_id, src_profile_id],
                )?;
            } else {
                transaction
                    .execute("DELETE FROM speaker_profiles WHERE id=?1", [src_profile_id])?;
            }
        }
        transaction.execute(
            "DELETE FROM knowledge_entities WHERE id=?1 AND game_sha256=?2",
            params![source_entity_id, game_sha256],
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn split_knowledge_entity(
        &self,
        game_sha256: &str,
        source_entity_id: i64,
        new_entity_type: &str,
        new_canonical_name: &str,
        new_aliases: &[String],
        assertion_ids: &[i64],
    ) -> Result<i64, StorageError> {
        validate_game_hash(game_sha256)?;
        let trimmed_name = new_canonical_name.trim();
        if source_entity_id <= 0
            || !matches!(
                new_entity_type,
                "character" | "place" | "item" | "mission" | "event" | "term"
            )
            || trimmed_name.is_empty()
            || trimmed_name.chars().count() > 100
            || new_aliases.len() > 16
            || new_aliases
                .iter()
                .any(|alias| alias.trim().is_empty() || alias.chars().count() > 100)
        {
            return Err(StorageError::InvalidInput(
                "dados para divisão de entidade fora dos limites",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.unchecked_transaction()?;
        let source_aliases_json: Option<String> = transaction
            .query_row(
                "SELECT aliases FROM knowledge_entities WHERE id=?1 AND game_sha256=?2",
                params![source_entity_id, game_sha256],
                |row| row.get(0),
            )
            .optional()?;
        let Some(source_aliases_json) = source_aliases_json else {
            return Err(StorageError::InvalidInput(
                "entidade de origem não encontrada neste jogo",
            ));
        };
        let duplicate: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM knowledge_entities WHERE game_sha256=?1 AND entity_type=?2 AND canonical_name=?3)",
            params![game_sha256, new_entity_type, trimmed_name],
            |row| row.get(0),
        )?;
        if duplicate {
            return Err(StorageError::InvalidInput(
                "já existe uma entidade com este tipo e nome neste jogo",
            ));
        }
        let clean_aliases: Vec<String> = new_aliases
            .iter()
            .map(|alias| alias.trim().to_string())
            .filter(|alias| !alias.is_empty() && alias != trimmed_name)
            .collect();
        let aliases_json = serde_json::to_string(&clean_aliases)
            .map_err(|_| StorageError::InvalidInput("aliases inválidos"))?;
        transaction.execute(
            "INSERT INTO knowledge_entities (game_sha256, entity_type, canonical_name, aliases, created_at) VALUES (?1, ?2, ?3, ?4, unixepoch())",
            params![game_sha256, new_entity_type, trimmed_name, aliases_json],
        )?;
        let new_entity_id = transaction.last_insert_rowid();
        let mut source_aliases: Vec<String> =
            serde_json::from_str(&source_aliases_json).unwrap_or_default();
        let previous_len = source_aliases.len();
        source_aliases.retain(|alias| alias != trimmed_name);
        if source_aliases.len() != previous_len {
            let updated_source_aliases = serde_json::to_string(&source_aliases)
                .map_err(|_| StorageError::InvalidInput("aliases inválidos"))?;
            transaction.execute(
                "UPDATE knowledge_entities SET aliases=?1 WHERE id=?2 AND game_sha256=?3",
                params![updated_source_aliases, source_entity_id, game_sha256],
            )?;
        }
        for &assertion_id in assertion_ids {
            if assertion_id <= 0 {
                return Err(StorageError::InvalidInput("afirmação inválida na divisão"));
            }
            let updated = transaction.execute(
                "UPDATE knowledge_assertions SET entity_id=?1 WHERE id=?2 AND entity_id=?3 AND game_sha256=?4",
                params![new_entity_id, assertion_id, source_entity_id, game_sha256],
            )?;
            if updated == 0 {
                return Err(StorageError::InvalidInput(
                    "afirmação selecionada não pertence à entidade de origem",
                ));
            }
        }
        transaction.commit()?;
        Ok(new_entity_id)
    }

    pub fn list_knowledge_assertion_conflicts(
        &self,
        game_sha256: &str,
    ) -> Result<Vec<KnowledgeAssertionConflict>, StorageError> {
        self.list_knowledge_assertion_conflicts_for_profile("default", game_sha256)
    }

    pub fn list_knowledge_assertion_conflicts_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
    ) -> Result<Vec<KnowledgeAssertionConflict>, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
        validate_game_hash(game_sha256)?;
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare(
            "SELECT id, profile_id, game_sha256, assertion_a_id, assertion_b_id, status, winning_assertion_id, resolution_note, created_at, resolved_at FROM knowledge_assertion_conflicts WHERE profile_id=?1 AND game_sha256=?2 ORDER BY status ASC, id DESC LIMIT 200",
        )?;
        let rows = statement.query_map(params![profile_id, game_sha256], |row| {
            Ok(KnowledgeAssertionConflict {
                id: row.get(0)?,
                profile_id: row.get(1)?,
                game_sha256: row.get(2)?,
                assertion_a_id: row.get(3)?,
                assertion_b_id: row.get(4)?,
                status: row.get(5)?,
                winning_assertion_id: row.get(6)?,
                resolution_note: row.get(7)?,
                created_at: row.get(8)?,
                resolved_at: row.get(9)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn flag_knowledge_assertion_conflict(
        &self,
        game_sha256: &str,
        assertion_first_id: i64,
        assertion_second_id: i64,
    ) -> Result<i64, StorageError> {
        self.flag_knowledge_assertion_conflict_for_profile(
            "default",
            game_sha256,
            assertion_first_id,
            assertion_second_id,
        )
    }

    pub fn flag_knowledge_assertion_conflict_for_profile(
        &self,
        profile_id: &str,
        game_sha256: &str,
        assertion_first_id: i64,
        assertion_second_id: i64,
    ) -> Result<i64, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
        validate_game_hash(game_sha256)?;
        if assertion_first_id <= 0
            || assertion_second_id <= 0
            || assertion_first_id == assertion_second_id
        {
            return Err(StorageError::InvalidInput(
                "selecione duas afirmações distintas para marcar conflito",
            ));
        }
        let (a_id, b_id) = if assertion_first_id < assertion_second_id {
            (assertion_first_id, assertion_second_id)
        } else {
            (assertion_second_id, assertion_first_id)
        };
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let valid: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM knowledge_assertions WHERE id=?1 AND profile_id=?4 AND game_sha256=?3 AND deleted_at IS NULL) AND EXISTS(SELECT 1 FROM knowledge_assertions WHERE id=?2 AND profile_id=?4 AND game_sha256=?3 AND deleted_at IS NULL)",
            params![a_id, b_id, game_sha256, profile_id],
            |row| row.get(0),
        )?;
        if !valid {
            return Err(StorageError::InvalidInput(
                "as duas afirmações devem estar ativas e pertencer ao mesmo jogo e perfil",
            ));
        }
        connection.execute(
            "INSERT INTO knowledge_assertion_conflicts(profile_id,game_sha256,assertion_a_id,assertion_b_id,status,created_at) VALUES(?1,?2,?3,?4,'open',unixepoch()) ON CONFLICT(assertion_a_id,assertion_b_id) DO UPDATE SET status='open', winning_assertion_id=NULL, resolution_note='', resolved_at=NULL",
            params![profile_id, game_sha256, a_id, b_id],
        )?;
        connection
            .query_row(
                "SELECT id FROM knowledge_assertion_conflicts WHERE assertion_a_id=?1 AND assertion_b_id=?2",
                params![a_id, b_id],
                |row| row.get(0),
            )
            .map_err(Into::into)
    }

    pub fn resolve_knowledge_assertion_conflict(
        &self,
        game_sha256: &str,
        conflict_id: i64,
        winning_assertion_id: Option<i64>,
        archive_loser: bool,
        resolution_note: &str,
    ) -> Result<(), StorageError> {
        validate_game_hash(game_sha256)?;
        let note = resolution_note.trim();
        if conflict_id <= 0 || note.chars().count() > 500 {
            return Err(StorageError::InvalidInput(
                "resolução de conflito fora dos limites",
            ));
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let transaction = connection.unchecked_transaction()?;
        let pair: Option<(i64, i64)> = transaction
            .query_row(
                "SELECT assertion_a_id, assertion_b_id FROM knowledge_assertion_conflicts WHERE id=?1 AND game_sha256=?2",
                params![conflict_id, game_sha256],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let Some((a_id, b_id)) = pair else {
            return Err(StorageError::InvalidInput(
                "conflito não encontrado neste jogo",
            ));
        };
        if let Some(winner) = winning_assertion_id {
            if winner != a_id && winner != b_id {
                return Err(StorageError::InvalidInput(
                    "a afirmação escolhida não pertence ao conflito",
                ));
            }
            if archive_loser {
                let loser = if winner == a_id { b_id } else { a_id };
                let current: Option<(String, String)> = transaction
                    .query_row(
                        "SELECT statement, origin FROM knowledge_assertions WHERE id=?1 AND game_sha256=?2 AND deleted_at IS NULL",
                        params![loser, game_sha256],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()?;
                if let Some((statement, origin)) = current {
                    transaction.execute(
                        "INSERT INTO knowledge_assertion_revisions(assertion_id,statement,origin,created_at) VALUES(?1,?2,?3,unixepoch())",
                        params![loser, statement, origin],
                    )?;
                    transaction.execute(
                        "UPDATE knowledge_assertions SET deleted_at=unixepoch() WHERE id=?1 AND game_sha256=?2 AND deleted_at IS NULL",
                        params![loser, game_sha256],
                    )?;
                }
            }
        }
        transaction.execute(
            "UPDATE knowledge_assertion_conflicts SET status='resolved', winning_assertion_id=?1, resolution_note=?2, resolved_at=unixepoch() WHERE id=?3 AND game_sha256=?4",
            params![winning_assertion_id, note, conflict_id, game_sha256],
        )?;
        transaction.commit()?;
        Ok(())
    }

    pub fn context_bundle(
        &self,
        game_sha256: &str,
        session_id: &str,
        cursor_dialog_id: i64,
        query: &str,
        max_chars: usize,
    ) -> Result<ContextBundle, StorageError> {
        self.context_bundle_with_scope(
            game_sha256,
            session_id,
            cursor_dialog_id,
            query,
            max_chars,
            false,
        )
    }

    pub fn context_bundle_with_scope(
        &self,
        game_sha256: &str,
        session_id: &str,
        cursor_dialog_id: i64,
        query: &str,
        max_chars: usize,
        include_all_sessions: bool,
    ) -> Result<ContextBundle, StorageError> {
        self.context_bundle_with_profile_and_branch(
            "default",
            None,
            game_sha256,
            session_id,
            cursor_dialog_id,
            query,
            max_chars,
            include_all_sessions,
        )
    }

    #[allow(clippy::too_many_arguments)]
    pub fn context_bundle_with_profile_and_branch(
        &self,
        profile_id: &str,
        branch_id: Option<&str>,
        game_sha256: &str,
        session_id: &str,
        cursor_dialog_id: i64,
        query: &str,
        max_chars: usize,
        include_all_sessions: bool,
    ) -> Result<ContextBundle, StorageError> {
        let profile_id = validate_profile_id(profile_id)?;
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
            "SELECT EXISTS(SELECT 1 FROM dialogs WHERE id=?1 AND game_sha256=?2 AND (?3=1 OR session_id=?4))",
            params![
                cursor_dialog_id,
                game_sha256,
                i64::from(include_all_sessions),
                session_id
            ],
            |row| row.get(0),
        )?;
        if !cursor_exists {
            return Err(StorageError::InvalidInput(
                "cursor não pertence ao jogo e sessão",
            ));
        }
        let mut statement = connection.prepare(
            "SELECT a.id, a.dialog_id, e.canonical_name, a.statement, a.origin FROM knowledge_assertions a JOIN knowledge_entities e ON e.id=a.entity_id JOIN dialogs d ON d.id=a.dialog_id WHERE a.profile_id=?1 AND a.game_sha256=?2 AND (?6=1 OR a.session_id=?3) AND (?7 IS NULL OR a.branch_id=?7) AND a.deleted_at IS NULL AND a.dialog_id<=?4 AND (?5='' OR a.statement LIKE '%' || ?5 || '%' OR e.canonical_name LIKE '%' || ?5 || '%') ORDER BY a.dialog_id DESC, a.id DESC LIMIT 128",
        )?;
        let rows = statement
            .query_map(
                params![
                    profile_id,
                    game_sha256,
                    session_id,
                    cursor_dialog_id,
                    query,
                    i64::from(include_all_sessions),
                    branch_id
                ],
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
}
