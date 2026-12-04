use super::*;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GameRecord {
    pub sha256: String,
    pub path: PathBuf,
    pub platform: Platform,
    pub size_bytes: u64,
    pub last_played_unix: Option<i64>,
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

impl AppStorage {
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
}
