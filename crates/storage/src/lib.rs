use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};

use emulator_contracts::{Platform, RomIdentity};
use rusqlite::{Connection, OptionalExtension, params};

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

pub struct AppStorage {
    connection: Mutex<Connection>,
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
}

impl AppStorage {
    pub fn open(path: impl AsRef<Path>) -> Result<Self, StorageError> {
        if let Some(parent) = path.as_ref().parent() {
            std::fs::create_dir_all(parent).map_err(|error| {
                StorageError::Sqlite(rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
            })?;
        }
        let connection = Connection::open(path)?;
        connection.busy_timeout(Duration::from_secs(3))?;
        connection.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")?;
        migrate(&connection)?;
        Ok(Self {
            connection: Mutex::new(connection),
        })
    }

    pub fn in_memory() -> Result<Self, StorageError> {
        let connection = Connection::open_in_memory()?;
        connection.execute_batch("PRAGMA foreign_keys = ON;")?;
        migrate(&connection)?;
        Ok(Self {
            connection: Mutex::new(connection),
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

    pub fn list_dialogs(&self, game_sha256: &str) -> Result<Vec<DialogRecord>, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut statement = connection.prepare("SELECT id, game_sha256, raw_text, corrected_text, ocr_model, crop_sha256, roi_x, roi_y, roi_width, roi_height, frame_width, frame_height, preprocessing, ocr_elapsed_ms, captured_at FROM dialogs WHERE game_sha256=?1 ORDER BY captured_at DESC, id DESC")?;
        let rows = statement.query_map([game_sha256], |row| {
            Ok(DialogRecord {
                id: row.get(0)?,
                game_sha256: row.get(1)?,
                raw_text: row.get(2)?,
                corrected_text: row.get(3)?,
                ocr_model: row.get(4)?,
                crop_sha256: row.get(5)?,
                roi_x: row.get(6)?,
                roi_y: row.get(7)?,
                roi_width: row.get(8)?,
                roi_height: row.get(9)?,
                frame_width: row.get(10)?,
                frame_height: row.get(11)?,
                preprocessing: row.get(12)?,
                ocr_elapsed_ms: row.get::<_, Option<i64>>(13)?.map(|value| value as u64),
                captured_at: row.get(14)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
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
            "UPDATE dialogs SET corrected_text=?1 WHERE id=?2",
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

fn migrate(connection: &Connection) -> Result<(), StorageError> {
    let mut version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version > 5 {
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
        connection.execute_batch("CREATE TABLE dialogs (id INTEGER PRIMARY KEY, crop_sha256 TEXT, raw_text TEXT NOT NULL, corrected_text TEXT); CREATE TABLE translations (id INTEGER PRIMARY KEY, dialog_id INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, translated_text TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(dialog_id, provider, model)); PRAGMA user_version=3;").unwrap();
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
        assert_eq!(version, 5);
        assert!(has_roi);
        let has_cache_key: bool = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('translations') WHERE name='provider_version')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert!(has_cache_key);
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
        connection.execute_batch("CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT); CREATE TABLE words(entry_id TEXT PRIMARY KEY,payload TEXT); CREATE TABLE word_forms(term TEXT,reading TEXT,entry_id TEXT,kind TEXT); CREATE TABLE kanji(literal TEXT PRIMARY KEY,payload TEXT);") .unwrap();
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
        drop(connection);
        let language = LanguageDatabase::open_optional(&path);
        assert!(language.is_ready());
        assert_eq!(language.release().unwrap().as_deref(), Some("fixture-v1"));
        assert_eq!(language.lookup_words("猫", 10).unwrap().len(), 1);
        assert_eq!(
            language.lookup_kanji("猫").unwrap().unwrap()["literal"],
            "猫"
        );
    }
}
