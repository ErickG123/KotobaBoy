use super::*;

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

impl AppStorage {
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
}
