use super::*;

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KanjiStrokeData {
    pub literal: String,
    pub view_box: [f64; 4],
    pub stroke_count: u32,
    pub strokes: Vec<KanjiStrokeReference>,
    pub dataset_release: String,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KanjiStrokeReference {
    pub order: u32,
    pub path: String,
    pub r#type: String,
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

    pub fn lookup_kanji_strokes(
        &self,
        literal: &str,
    ) -> Result<Option<KanjiStrokeData>, StorageError> {
        let Some(connection) = &self.connection else {
            return Ok(None);
        };
        if literal.chars().count() != 1 {
            return Ok(None);
        }
        let connection = connection.lock().map_err(|_| StorageError::Poisoned)?;
        let has_dataset: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='kanji_strokes')",
            [],
            |row| row.get(0),
        )?;
        if !has_dataset {
            return Ok(None);
        }
        let payload: Option<String> = connection
            .query_row(
                "SELECT payload FROM kanji_strokes WHERE literal=?1",
                [literal],
                |row| row.get(0),
            )
            .optional()?;
        payload
            .map(|json| {
                serde_json::from_str(&json)
                    .map_err(|_| StorageError::InvalidInput("referência de traços inválida"))
            })
            .transpose()
    }
}
