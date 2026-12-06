use super::*;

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
    pub frame_sequence: Option<u64>,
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
    pub frame_sequence: Option<u64>,
    pub preprocessing: String,
    pub ocr_elapsed_ms: u64,
}

impl AppStorage {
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
            if !fits_frame
                || !valid_hash
                || !valid_preprocessing
                || capture.ocr_elapsed_ms > 90_000
                || capture
                    .frame_sequence
                    .is_some_and(|sequence| sequence > i64::MAX as u64)
            {
                return Err(StorageError::InvalidInput(
                    "metadados da captura OCR invalidos",
                ));
            }
        }
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection.execute(
            "INSERT INTO dialogs (game_sha256, session_id, raw_text, corrected_text, ocr_model, crop_sha256, roi_x, roi_y, roi_width, roi_height, frame_width, frame_height, preprocessing, ocr_elapsed_ms, frame_sequence, captured_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, unixepoch())",
            params![game_sha256, session_id, raw_text, corrected_text, ocr_model,
                capture.map(|value| value.crop_sha256.as_str()), capture.map(|value| value.roi_x), capture.map(|value| value.roi_y),
                capture.map(|value| value.roi_width), capture.map(|value| value.roi_height), capture.map(|value| value.frame_width),
                capture.map(|value| value.frame_height), capture.map(|value| value.preprocessing.as_str()), capture.map(|value| value.ocr_elapsed_ms as i64), capture.and_then(|value| value.frame_sequence).map(|value| value as i64)],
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
        let mut statement = connection.prepare("SELECT id, game_sha256, session_id, raw_text, corrected_text, ocr_model, crop_sha256, roi_x, roi_y, roi_width, roi_height, frame_width, frame_height, preprocessing, ocr_elapsed_ms, frame_sequence, captured_at FROM dialogs WHERE game_sha256=?1 ORDER BY captured_at DESC, id DESC")?;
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
                frame_sequence: row.get::<_, Option<i64>>(15)?.map(|value| value as u64),
                captured_at: row.get(16)?,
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
}
