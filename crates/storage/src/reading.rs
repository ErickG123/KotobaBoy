use super::*;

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

impl AppStorage {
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
}
