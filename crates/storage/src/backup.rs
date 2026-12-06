use super::*;

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseBackupInspection {
    pub schema_version: u32,
    pub supported_schema_version: u32,
    pub format_version: u32,
    pub created_at: i64,
    pub requires_migration: bool,
}

impl AppStorage {
    pub fn open(path: impl AsRef<Path>) -> Result<Self, StorageError> {
        let path = path.as_ref().to_path_buf();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|error| {
                StorageError::Sqlite(rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
            })?;
        }
        let connection = Connection::open(&path)?;
        connection.busy_timeout(Duration::from_secs(3))?;
        connection.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")?;
        migrate(&connection)?;
        Ok(Self {
            connection: Arc::new(Mutex::new(connection)),
            database_path: Some(path),
        })
    }

    pub fn backup_database(
        &self,
        destination: impl AsRef<Path>,
        created_at: i64,
    ) -> Result<i64, StorageError> {
        let source = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut copy = Connection::open(destination)?;
        {
            let backup = rusqlite::backup::Backup::new(&source, &mut copy)?;
            backup.run_to_completion(128, Duration::from_millis(20), None)?;
        }
        copy.execute_batch("PRAGMA journal_mode=DELETE;")?;
        let schema_version: i64 = copy.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        copy.execute_batch("CREATE TABLE kotobaboy_backup_manifest (schema_version INTEGER NOT NULL, created_at INTEGER NOT NULL, format_version INTEGER NOT NULL);")?;
        copy.execute(
            "INSERT INTO kotobaboy_backup_manifest VALUES (?1, ?2, 1)",
            params![schema_version, created_at],
        )?;
        let integrity: String = copy.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
        if integrity != "ok" {
            return Err(StorageError::InvalidInput(
                "cÃ³pia de seguranÃ§a falhou na verificaÃ§Ã£o de integridade",
            ));
        }
        Ok(schema_version)
    }

    pub fn schema_version(&self) -> Result<i64, StorageError> {
        let connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(Into::into)
    }

    pub fn inspect_database_backup(
        path: impl AsRef<Path>,
        supported_schema_version: i64,
    ) -> Result<DatabaseBackupInspection, StorageError> {
        let connection = Connection::open_with_flags(
            path,
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
        )?;
        let integrity: String =
            connection.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
        if integrity != "ok" {
            return Err(StorageError::InvalidInput(
                "backup reprovado em PRAGMA integrity_check",
            ));
        }

        let manifest_exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='kotobaboy_backup_manifest')",
            [],
            |row| row.get(0),
        )?;
        if !manifest_exists {
            return Err(StorageError::InvalidInput("manifesto de backup ausente"));
        }
        let manifest_rows: i64 = connection.query_row(
            "SELECT COUNT(*) FROM kotobaboy_backup_manifest",
            [],
            |row| row.get(0),
        )?;
        if manifest_rows != 1 {
            return Err(StorageError::InvalidInput(
                "manifesto de backup precisa conter exatamente um registro",
            ));
        }
        let (manifest_schema, created_at, format_version): (i64, i64, i64) = connection.query_row(
            "SELECT schema_version,created_at,format_version FROM kotobaboy_backup_manifest",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )?;
        let database_schema: i64 =
            connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if manifest_schema != database_schema {
            return Err(StorageError::InvalidInput(
                "versão do manifesto não corresponde ao banco",
            ));
        }
        if format_version != 1 {
            return Err(StorageError::InvalidInput(
                "versão de formato do backup não suportada",
            ));
        }
        if database_schema < 1 || database_schema > supported_schema_version {
            return Err(StorageError::UnsupportedSchema(database_schema));
        }
        let required_tables = [
            ("games", 1),
            ("dialogs", 1),
            ("vocabulary", 1),
            ("translations", 2),
            ("glossary_entries", 6),
            ("knowledge_entities", 7),
            ("knowledge_assertions", 7),
            ("learner_profiles", 8),
            ("learning_items", 8),
            ("learning_events", 8),
            ("study_cards", 9),
            ("study_review_events", 9),
            ("study_attempts", 13),
            ("personal_notes", 10),
            ("context_bookmarks", 10),
            ("study_goals", 11),
            ("kanji_handwriting_attempts", 17),
            ("reading_captures", 18),
            ("reading_positions", 19),
            ("translation_revisions", 20),
            ("knowledge_assertion_revisions", 21),
            ("speaker_profiles", 23),
            ("dialog_speaker_assignments", 23),
            ("learning_profile_settings", 27),
        ];
        for (table, introduced_in) in required_tables {
            if database_schema < introduced_in {
                continue;
            }
            let exists: bool = connection.query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name=?1)",
                [table],
                |row| row.get(0),
            )?;
            if !exists {
                return Err(StorageError::InvalidInput(
                    "backup sem uma tabela exigida pelo schema declarado",
                ));
            }
        }
        let schema_version = u32::try_from(database_schema)
            .map_err(|_| StorageError::UnsupportedSchema(database_schema))?;
        let supported_schema_version = u32::try_from(supported_schema_version)
            .map_err(|_| StorageError::UnsupportedSchema(supported_schema_version))?;
        Ok(DatabaseBackupInspection {
            schema_version,
            supported_schema_version,
            format_version: u32::try_from(format_version)
                .map_err(|_| StorageError::UnsupportedSchema(format_version))?,
            created_at,
            requires_migration: schema_version < supported_schema_version,
        })
    }

    pub fn restore_database_backup(
        &self,
        source_path: impl AsRef<Path>,
    ) -> Result<PathBuf, StorageError> {
        let database_path = self
            .database_path
            .as_ref()
            .ok_or(StorageError::InvalidInput(
                "restore requer banco persistente",
            ))?;
        let supported_schema = self.schema_version()?;
        Self::inspect_database_backup(&source_path, supported_schema)?;
        let parent = database_path.parent().ok_or(StorageError::InvalidInput(
            "diretorio do banco indisponivel",
        ))?;
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| StorageError::InvalidInput("relogio do sistema invalido"))?
            .as_nanos();
        let rollback_path = parent.join(format!("kotobaboy-pre-restore-{stamp}.kbbackup"));
        let staging_path = parent.join(format!("kotobaboy-restore-{stamp}.sqlite3"));
        let mut connection = self.connection.lock().map_err(|_| StorageError::Poisoned)?;
        let mut rollback_ready = false;
        let mut replacement_started = false;
        let result = (|| {
            backup_connection(&connection, &rollback_path, unix_timestamp())?;
            rollback_ready = true;
            let source = Connection::open_with_flags(
                source_path.as_ref(),
                rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY
                    | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
            )?;
            let mut staging = Connection::open(&staging_path)?;
            {
                let backup = rusqlite::backup::Backup::new(&source, &mut staging)?;
                backup.run_to_completion(128, Duration::from_millis(20), None)?;
            }
            staging.execute_batch("DROP TABLE kotobaboy_backup_manifest;")?;
            staging.execute_batch("PRAGMA foreign_keys=ON;")?;
            migrate(&staging)?;
            validate_database_integrity(&staging)?;
            let mut restore_error = None;
            replacement_started = true;
            {
                let backup = rusqlite::backup::Backup::new(&staging, &mut connection)?;
                if let Err(error) = backup.run_to_completion(128, Duration::from_millis(20), None) {
                    restore_error = Some(StorageError::from(error));
                }
            }
            if let Some(error) = restore_error {
                rollback_database(&rollback_path, &mut connection)?;
                return Err(error);
            }
            connection.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
            validate_database_integrity(&connection)?;
            Ok(())
        })();
        let _ = std::fs::remove_file(&staging_path);
        if result.is_err() {
            if rollback_ready && replacement_started {
                let _ = rollback_database(&rollback_path, &mut connection);
            } else {
                let _ = std::fs::remove_file(&rollback_path);
            }
        }
        result.map(|()| rollback_path)
    }

    pub fn in_memory() -> Result<Self, StorageError> {
        let connection = Connection::open_in_memory()?;
        connection.execute_batch("PRAGMA foreign_keys = ON;")?;
        migrate(&connection)?;
        Ok(Self {
            connection: Arc::new(Mutex::new(connection)),
            database_path: None,
        })
    }
}
