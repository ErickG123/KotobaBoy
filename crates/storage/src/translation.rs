use super::*;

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

impl AppStorage {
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
}
