use super::*;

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

impl AppStorage {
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
}
