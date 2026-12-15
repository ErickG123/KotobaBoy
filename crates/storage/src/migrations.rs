use rusqlite::{Connection, OptionalExtension};

use super::StorageError;

pub(super) fn migrate(connection: &Connection) -> Result<(), StorageError> {
    let mut version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version > 31 {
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
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 5 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE glossary_entries (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE CASCADE,
                source_term TEXT NOT NULL CHECK(length(source_term) BETWEEN 1 AND 64),
                reading TEXT,
                preferred_translation TEXT NOT NULL CHECK(length(preferred_translation) BETWEEN 1 AND 128),
                aliases TEXT NOT NULL DEFAULT '[]',
                note TEXT,
                exclude_from_review INTEGER NOT NULL DEFAULT 0 CHECK(exclude_from_review IN (0,1)),
                updated_at INTEGER NOT NULL
             );
             CREATE UNIQUE INDEX glossary_scope_term_idx ON glossary_entries(COALESCE(game_sha256, ''), source_term);
             PRAGMA user_version=6;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 6 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE knowledge_entities (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE,
                entity_type TEXT NOT NULL CHECK(entity_type IN ('character','place','item','mission','event','term')),
                canonical_name TEXT NOT NULL CHECK(length(canonical_name) BETWEEN 1 AND 100),
                aliases TEXT NOT NULL DEFAULT '[]',
                created_at INTEGER NOT NULL,
                UNIQUE(game_sha256, entity_type, canonical_name)
             );
             CREATE TABLE knowledge_assertions (
                id INTEGER PRIMARY KEY,
                entity_id INTEGER NOT NULL REFERENCES knowledge_entities(id) ON DELETE CASCADE,
                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE,
                session_id TEXT NOT NULL,
                dialog_id INTEGER NOT NULL REFERENCES dialogs(id) ON DELETE CASCADE,
                statement TEXT NOT NULL CHECK(length(statement) BETWEEN 1 AND 1000),
                origin TEXT NOT NULL CHECK(origin IN ('observation','inference','humanConfirmed')),
                created_at INTEGER NOT NULL
             );
             CREATE INDEX knowledge_cursor_idx ON knowledge_assertions(game_sha256, session_id, dialog_id);
             PRAGMA user_version=7;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 7 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE learner_profiles (
                id TEXT PRIMARY KEY NOT NULL CHECK(length(id) BETWEEN 1 AND 64),
                name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
                created_at INTEGER NOT NULL
             );
             CREATE TABLE learning_items (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                item_type TEXT NOT NULL CHECK(item_type IN ('lexeme','kanji','grammar')),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '',
                sense_key TEXT NOT NULL DEFAULT '',
                UNIQUE(profile_id, item_type, lemma, reading, sense_key)
             );
             CREATE TABLE learning_events (
                event_id TEXT PRIMARY KEY NOT NULL,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                item_id INTEGER NOT NULL REFERENCES learning_items(id) ON DELETE CASCADE,
                dimension TEXT NOT NULL CHECK(dimension IN ('recognition','meaning','reading','sentenceUse','retention')),
                event_type TEXT NOT NULL CHECK(event_type IN ('exposure','lookup','reveal','answer','review','selfAssessment')),
                correct INTEGER CHECK(correct IN (0,1) OR correct IS NULL),
                game_sha256 TEXT,
                dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                occurred_at INTEGER NOT NULL,
                CHECK((event_type IN ('answer','review','selfAssessment') AND correct IS NOT NULL) OR (event_type NOT IN ('answer','review','selfAssessment') AND correct IS NULL))
             );
             CREATE INDEX learning_events_projection_idx ON learning_events(profile_id, item_id, dimension, occurred_at, event_id);
             PRAGMA user_version=8;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 8 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_cards (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                card_type TEXT NOT NULL CHECK(card_type IN ('word','phrase','kanji','grammar','audio')),
                front TEXT NOT NULL CHECK(length(front) BETWEEN 1 AND 2000),
                back TEXT NOT NULL CHECK(length(back) BETWEEN 1 AND 4000),
                source_text TEXT CHECK(source_text IS NULL OR length(source_text)<=20000),
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL,
                dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                created_at INTEGER NOT NULL,
                due_at INTEGER NOT NULL,
                interval_days INTEGER NOT NULL DEFAULT 0 CHECK(interval_days>=0),
                repetitions INTEGER NOT NULL DEFAULT 0 CHECK(repetitions>=0),
                ease_milli INTEGER NOT NULL DEFAULT 2500 CHECK(ease_milli BETWEEN 1300 AND 2800),
                algorithm_version TEXT NOT NULL DEFAULT 'kotobaboy-sm2-4grade-v1'
             );
             CREATE INDEX study_cards_due_idx ON study_cards(profile_id, due_at, id);
             CREATE TABLE study_review_events (
                id INTEGER PRIMARY KEY,
                card_id INTEGER NOT NULL REFERENCES study_cards(id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                grade INTEGER NOT NULL CHECK(grade BETWEEN 0 AND 3),
                previous_due_at INTEGER NOT NULL,
                due_at INTEGER NOT NULL,
                interval_days INTEGER NOT NULL,
                repetitions INTEGER NOT NULL,
                ease_milli INTEGER NOT NULL,
                algorithm_version TEXT NOT NULL,
                reviewed_at INTEGER NOT NULL
             );
             CREATE INDEX study_review_history_idx ON study_review_events(profile_id, card_id, reviewed_at, id);
             PRAGMA user_version=9;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 9 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE personal_notes (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL,
                session_id TEXT,
                dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
                note TEXT NOT NULL CHECK(length(note) BETWEEN 1 AND 5000),
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
             );
             CREATE INDEX personal_notes_context_idx ON personal_notes(profile_id, game_sha256, session_id, dialog_id, updated_at DESC);
             CREATE TABLE context_bookmarks (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL,
                session_id TEXT,
                dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
                context_text TEXT NOT NULL CHECK(length(context_text) BETWEEN 1 AND 20000),
                created_at INTEGER NOT NULL
             );
             CREATE INDEX context_bookmarks_context_idx ON context_bookmarks(profile_id, game_sha256, session_id, dialog_id, created_at DESC);
             PRAGMA user_version=10;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 10 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_goals (
                profile_id TEXT PRIMARY KEY NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                daily_review_target INTEGER NOT NULL CHECK(daily_review_target BETWEEN 1 AND 500),
                updated_at INTEGER NOT NULL
             );
             PRAGMA user_version=11;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 11 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "ALTER TABLE dialogs ADD COLUMN correction_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(correction_confirmed IN (0,1));
             CREATE INDEX dialogs_corrected_study_idx ON dialogs(correction_confirmed, captured_at DESC, id DESC);
             PRAGMA user_version=12;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 12 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_attempts (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=13;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 13 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_attempts_v13 (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             INSERT INTO study_attempts_v13 SELECT * FROM study_attempts;
             DROP TABLE study_attempts;
             ALTER TABLE study_attempts_v13 RENAME TO study_attempts;
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=14;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 14 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_attempts_v14 (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening','sentence-builder')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             INSERT INTO study_attempts_v14 SELECT * FROM study_attempts;
             DROP TABLE study_attempts;
             ALTER TABLE study_attempts_v14 RENAME TO study_attempts;
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=15;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 15 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE study_attempts_v15 (
                event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening','sentence-builder','vocabulary-meaning')),
                answer TEXT NOT NULL CHECK(length(answer)<=2000),
                correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
             );
             INSERT INTO study_attempts_v15 SELECT * FROM study_attempts;
             DROP TABLE study_attempts;
             ALTER TABLE study_attempts_v15 RENAME TO study_attempts;
             CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id, occurred_at DESC, event_id DESC);
             PRAGMA user_version=16;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 16 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE kanji_handwriting_attempts (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                literal TEXT NOT NULL CHECK(length(literal) BETWEEN 1 AND 4),
                dataset_release TEXT NOT NULL CHECK(length(dataset_release) BETWEEN 1 AND 64),
                strokes_json TEXT NOT NULL CHECK(length(strokes_json)<=3000000),
                feedback_status TEXT NOT NULL CHECK(feedback_status IN ('unknown','incomplete','approximate-match','needs-practice')),
                created_at INTEGER NOT NULL CHECK(created_at>0)
             );
             CREATE INDEX kanji_handwriting_attempt_profile_idx ON kanji_handwriting_attempts(profile_id,literal,created_at DESC,id DESC);
             PRAGMA user_version=17;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 17 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE reading_captures (
                id INTEGER PRIMARY KEY,
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                source_kind TEXT NOT NULL CHECK(source_kind IN ('local-text','local-image')),
                content_hash TEXT NOT NULL CHECK(length(content_hash)=64),
                display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 160),
                text_snapshot TEXT NOT NULL CHECK(length(text_snapshot) BETWEEN 1 AND 800000),
                created_at INTEGER NOT NULL CHECK(created_at>0)
             );
             CREATE INDEX reading_capture_profile_idx ON reading_captures(profile_id,created_at DESC,id DESC);
             PRAGMA user_version=18;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 18 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE reading_positions (
                profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                edition_hash TEXT NOT NULL CHECK(length(edition_hash)=64),
                page_index INTEGER NOT NULL CHECK(page_index BETWEEN 0 AND 49),
                direction TEXT NOT NULL CHECK(direction IN ('rtl','ltr')),
                zoom_percent INTEGER NOT NULL CHECK(zoom_percent BETWEEN 50 AND 250),
                updated_at INTEGER NOT NULL CHECK(updated_at>0),
                PRIMARY KEY(profile_id,edition_hash)
             );
             PRAGMA user_version=19;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 19 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE translation_revisions (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE CHECK(length(game_sha256)=64),
                source_text TEXT NOT NULL CHECK(length(source_text) BETWEEN 1 AND 20000),
                context TEXT NOT NULL CHECK(length(context)<=1000),
                natural_text TEXT NOT NULL CHECK(length(natural_text) BETWEEN 1 AND 4000),
                literal_text TEXT CHECK(literal_text IS NULL OR length(literal_text)<=4000),
                explanation_text TEXT CHECK(explanation_text IS NULL OR length(explanation_text)<=4000),
                restored_from_id INTEGER REFERENCES translation_revisions(id) ON DELETE SET NULL,
                reviewed_at INTEGER NOT NULL CHECK(reviewed_at>0)
             );
             CREATE INDEX translation_revision_lookup_idx ON translation_revisions(game_sha256,source_text,context,id DESC);
             PRAGMA user_version=20;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 20 {
        let transaction = connection.unchecked_transaction()?;
        let has_assertions: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge_assertions')",
            [],
            |row| row.get(0),
        )?;
        let has_deleted_at = if has_assertions {
            let mut columns = transaction.prepare("PRAGMA table_info(knowledge_assertions)")?;
            let names = columns
                .query_map([], |row| row.get::<_, String>(1))?
                .collect::<Result<Vec<_>, _>>()?;
            names.iter().any(|name| name == "deleted_at")
        } else {
            false
        };
        if has_assertions && !has_deleted_at {
            transaction
                .execute_batch("ALTER TABLE knowledge_assertions ADD COLUMN deleted_at INTEGER;")?;
        }
        transaction.execute_batch(
            "CREATE TABLE IF NOT EXISTS knowledge_assertion_revisions (
                id INTEGER PRIMARY KEY,
                assertion_id INTEGER NOT NULL REFERENCES knowledge_assertions(id) ON DELETE CASCADE,
                statement TEXT NOT NULL CHECK(length(statement) BETWEEN 1 AND 1000),
                origin TEXT NOT NULL CHECK(origin IN ('observation','inference','humanConfirmed')),
                created_at INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS knowledge_assertion_revision_idx ON knowledge_assertion_revisions(assertion_id,id DESC);
             PRAGMA user_version=21;",
        )?;
        if has_assertions {
            transaction.execute_batch("CREATE INDEX IF NOT EXISTS knowledge_active_cursor_idx ON knowledge_assertions(game_sha256,session_id,dialog_id) WHERE deleted_at IS NULL;")?;
        }
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 21 {
        let transaction = connection.unchecked_transaction()?;
        let has_events: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='learning_events')",
            [],
            |row| row.get(0),
        )?;
        let event_columns = if has_events {
            let mut columns = transaction.prepare("PRAGMA table_info(learning_events)")?;
            columns
                .query_map([], |row| row.get::<_, String>(1))?
                .collect::<Result<Vec<_>, _>>()?
        } else {
            Vec::new()
        };
        let has_excluded_at = event_columns.iter().any(|name| name == "excluded_at");
        if has_events && !has_excluded_at {
            transaction
                .execute_batch("ALTER TABLE learning_events ADD COLUMN excluded_at INTEGER;")?;
        }
        let can_index_projection = ["profile_id", "item_id", "dimension", "occurred_at"]
            .iter()
            .all(|column| event_columns.iter().any(|name| name == column));
        if can_index_projection {
            transaction.execute_batch("CREATE INDEX IF NOT EXISTS learning_events_active_projection_idx ON learning_events(profile_id,item_id,dimension,occurred_at) WHERE excluded_at IS NULL;")?;
        }
        transaction.execute_batch("PRAGMA user_version=22;")?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 22 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE speaker_profiles (
                id INTEGER PRIMARY KEY,
                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE,
                entity_id INTEGER NOT NULL UNIQUE REFERENCES knowledge_entities(id) ON DELETE CASCADE,
                pronouns TEXT CHECK(pronouns IS NULL OR length(pronouns)<=240),
                honorifics TEXT CHECK(honorifics IS NULL OR length(honorifics)<=240),
                formality TEXT CHECK(formality IS NULL OR length(formality)<=240),
                contractions TEXT CHECK(contractions IS NULL OR length(contractions)<=240),
                dialect TEXT CHECK(dialect IS NULL OR length(dialect)<=240),
                recurring_expressions TEXT NOT NULL DEFAULT '[]' CHECK(length(recurring_expressions)<=8192),
                updated_at INTEGER NOT NULL CHECK(updated_at>0),
                UNIQUE(game_sha256,entity_id)
             );
             CREATE TABLE dialog_speaker_assignments (
                dialog_id INTEGER PRIMARY KEY REFERENCES dialogs(id) ON DELETE CASCADE,
                speaker_profile_id INTEGER NOT NULL REFERENCES speaker_profiles(id) ON DELETE CASCADE,
                assigned_at INTEGER NOT NULL CHECK(assigned_at>0)
             );
             CREATE INDEX speaker_assignment_profile_idx ON dialog_speaker_assignments(speaker_profile_id,dialog_id);
             CREATE TRIGGER speaker_assignment_same_game_insert BEFORE INSERT ON dialog_speaker_assignments
             WHEN (SELECT game_sha256 FROM dialogs WHERE id=NEW.dialog_id) != (SELECT game_sha256 FROM speaker_profiles WHERE id=NEW.speaker_profile_id)
             BEGIN SELECT RAISE(ABORT,'speaker assignment must stay within one game'); END;
             CREATE TRIGGER speaker_assignment_same_game_update BEFORE UPDATE ON dialog_speaker_assignments
             WHEN (SELECT game_sha256 FROM dialogs WHERE id=NEW.dialog_id) != (SELECT game_sha256 FROM speaker_profiles WHERE id=NEW.speaker_profile_id)
             BEGIN SELECT RAISE(ABORT,'speaker assignment must stay within one game'); END;
             PRAGMA user_version=23;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == 23 {
        let has_events: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='learning_events')",
            [],
            |row| row.get(0),
        )?;
        let event_columns = if has_events {
            let mut columns = connection.prepare("PRAGMA table_info(learning_events)")?;
            columns
                .query_map([], |row| row.get::<_, String>(1))?
                .collect::<Result<Vec<_>, _>>()?
        } else {
            Vec::new()
        };
        let has_game_hash_column: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('dialogs') WHERE name='game_sha256')",
            [],
            |row| row.get(0),
        )?;
        let can_rebuild_events = has_game_hash_column
            && [
                "event_id",
                "profile_id",
                "item_id",
                "dimension",
                "event_type",
                "correct",
                "game_sha256",
                "dialog_id",
                "occurred_at",
                "excluded_at",
            ]
            .iter()
            .all(|column| event_columns.iter().any(|name| name == column));
        if has_events && can_rebuild_events {
            let has_attempts: bool = connection.query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='study_attempts')",
                [],
                |row| row.get(0),
            )?;
            connection.execute_batch("PRAGMA foreign_keys=OFF;")?;
            let migration = (|| {
                let transaction = connection.unchecked_transaction()?;
                transaction.execute_batch(
                    "DROP INDEX IF EXISTS learning_events_projection_idx;
                     DROP INDEX IF EXISTS learning_events_active_projection_idx;",
                )?;
                if has_attempts {
                    transaction.execute_batch("DROP INDEX IF EXISTS study_attempt_history_idx;")?;
                    transaction.execute_batch(
                        "ALTER TABLE study_attempts RENAME TO study_attempts_v23;",
                    )?;
                }
                transaction.execute_batch(
                    "ALTER TABLE learning_events RENAME TO learning_events_v23;
                     CREATE TABLE learning_events (
                        event_id TEXT PRIMARY KEY NOT NULL,
                        profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                        item_id INTEGER NOT NULL REFERENCES learning_items(id) ON DELETE CASCADE,
                        dimension TEXT NOT NULL CHECK(dimension IN ('recognition','meaning','reading','sentenceUse','retention','writing')),
                        event_type TEXT NOT NULL CHECK(event_type IN ('exposure','lookup','reveal','answer','review','selfAssessment')),
                        correct INTEGER CHECK(correct IN (0,1) OR correct IS NULL),
                        game_sha256 TEXT,
                        dialog_id INTEGER REFERENCES dialogs(id) ON DELETE SET NULL,
                        occurred_at INTEGER NOT NULL,
                        excluded_at INTEGER,
                        CHECK((event_type IN ('answer','review','selfAssessment') AND correct IS NOT NULL) OR (event_type NOT IN ('answer','review','selfAssessment') AND correct IS NULL))
                     );
                     INSERT INTO learning_events SELECT event_id,profile_id,item_id,dimension,event_type,correct,game_sha256,dialog_id,occurred_at,excluded_at FROM learning_events_v23;
                     CREATE INDEX learning_events_projection_idx ON learning_events(profile_id,item_id,dimension,occurred_at,event_id);
                     CREATE INDEX learning_events_active_projection_idx ON learning_events(profile_id,item_id,dimension,occurred_at) WHERE excluded_at IS NULL;",
                )?;
                if has_attempts {
                    transaction.execute_batch(
                        "CREATE TABLE study_attempts (
                            event_id TEXT PRIMARY KEY NOT NULL REFERENCES learning_events(event_id) ON DELETE CASCADE,
                            profile_id TEXT NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                            objective TEXT NOT NULL CHECK(objective IN ('particle-cloze','conjugation-cloze','kanji-reading','audio-listening','sentence-builder','vocabulary-meaning')),
                            answer TEXT NOT NULL CHECK(length(answer)<=2000),
                            correct INTEGER NOT NULL CHECK(correct IN (0,1)),
                            exercise_snapshot TEXT NOT NULL CHECK(length(exercise_snapshot)<=65536),
                            rubric_snapshot TEXT NOT NULL CHECK(length(rubric_snapshot)<=16384),
                            item_type TEXT NOT NULL CHECK(item_type='lexeme'),
                            lemma TEXT NOT NULL CHECK(length(lemma) BETWEEN 1 AND 100),
                            reading TEXT NOT NULL DEFAULT '' CHECK(length(reading)<=100),
                            game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                            dialog_id INTEGER NOT NULL CHECK(dialog_id>0),
                            occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
                         );
                         INSERT INTO study_attempts SELECT * FROM study_attempts_v23;
                         CREATE INDEX study_attempt_history_idx ON study_attempts(profile_id,occurred_at DESC,event_id DESC);
                         DROP TABLE study_attempts_v23;",
                    )?;
                }
                transaction.execute_batch(
                    "DROP TABLE learning_events_v23;
                     PRAGMA user_version=24;",
                )?;
                transaction.commit()
            })();
            let foreign_keys = connection.execute_batch("PRAGMA foreign_keys=ON;");
            migration?;
            foreign_keys?;
            let foreign_key_problem: Option<String> = connection
                .query_row("PRAGMA foreign_key_check", [], |row| {
                    let table: String = row.get(0)?;
                    let row_id: Option<i64> = row.get(1)?;
                    Ok(format!("{table}:{row_id:?}"))
                })
                .optional()?;
            if foreign_key_problem.is_some() {
                return Err(StorageError::InvalidInput(
                    "migração de evidências de escrita violou chaves estrangeiras",
                ));
            }
        } else if version < 24 {
            connection.execute_batch("PRAGMA user_version=24;")?;
        }
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 25 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE IF NOT EXISTS adventure_sessions (
                session_id TEXT PRIMARY KEY NOT NULL CHECK(length(session_id) BETWEEN 1 AND 128),
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL CHECK(game_sha256 IS NULL OR length(game_sha256)=64),
                started_at INTEGER NOT NULL,
                ended_at INTEGER,
                end_reason TEXT CHECK(end_reason IS NULL OR end_reason IN ('ROM trocada','app-closed')),
                CHECK((ended_at IS NULL AND end_reason IS NULL) OR (ended_at IS NOT NULL AND end_reason IS NOT NULL AND ended_at>=started_at))
             );
             CREATE INDEX IF NOT EXISTS adventure_sessions_game_started_idx ON adventure_sessions(game_sha256,started_at DESC,session_id);
             PRAGMA user_version=25;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 26 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE IF NOT EXISTS emulator_timeline_events (
                event_id TEXT PRIMARY KEY NOT NULL CHECK(length(event_id) BETWEEN 1 AND 128),
                event_type TEXT NOT NULL CHECK(event_type IN ('screenshot','saveState','rewind')),
                game_sha256 TEXT REFERENCES games(sha256) ON DELETE SET NULL CHECK(game_sha256 IS NULL OR length(game_sha256)=64),
                session_id TEXT NOT NULL CHECK(length(session_id) BETWEEN 1 AND 128),
                title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
                detail TEXT NOT NULL CHECK(length(detail)<=500),
                occurred_at INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS emulator_timeline_events_game_time_idx ON emulator_timeline_events(game_sha256,occurred_at DESC,event_id DESC);
             PRAGMA user_version=26;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 27 {
        let transaction = connection.unchecked_transaction()?;
        transaction.execute_batch(
            "CREATE TABLE IF NOT EXISTS learning_profile_settings (
                profile_id TEXT PRIMARY KEY NOT NULL REFERENCES learner_profiles(id) ON DELETE CASCADE,
                timezone TEXT NOT NULL DEFAULT 'UTC' CHECK(length(timezone) BETWEEN 1 AND 128),
                policy_version TEXT NOT NULL DEFAULT 'qualitative-v1' CHECK(length(policy_version) BETWEEN 1 AND 64),
                minimum_evidence INTEGER NOT NULL DEFAULT 3 CHECK(minimum_evidence BETWEEN 1 AND 100),
                recognized_threshold_milli INTEGER NOT NULL DEFAULT 500 CHECK(recognized_threshold_milli BETWEEN 1 AND 1000),
                consolidated_threshold_milli INTEGER NOT NULL DEFAULT 800 CHECK(consolidated_threshold_milli BETWEEN 1 AND 1000),
                updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
                CHECK(consolidated_threshold_milli >= recognized_threshold_milli)
             );
             INSERT OR IGNORE INTO learning_profile_settings(profile_id)
                SELECT id FROM learner_profiles;
             PRAGMA user_version=27;",
        )?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 28 {
        let transaction = connection.unchecked_transaction()?;
        let dialogs_table_exists: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='dialogs')",
            [],
            |row| row.get(0),
        )?;
        if dialogs_table_exists {
            let frame_sequence_exists: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('dialogs') WHERE name='frame_sequence')",
                [],
                |row| row.get(0),
            )?;
            if !frame_sequence_exists {
                transaction.execute_batch(
                    "ALTER TABLE dialogs ADD COLUMN frame_sequence INTEGER CHECK(frame_sequence IS NULL OR frame_sequence >= 0);",
                )?;
            }
        }
        transaction.execute_batch("PRAGMA user_version=28;")?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 29 {
        let transaction = connection.unchecked_transaction()?;
        let study_cards_exists: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='study_cards')",
            [],
            |row| row.get(0),
        )?;
        if study_cards_exists {
            let suspended_at_exists: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('study_cards') WHERE name='suspended_at')",
                [],
                |row| row.get(0),
            )?;
            if !suspended_at_exists {
                transaction
                    .execute_batch("ALTER TABLE study_cards ADD COLUMN suspended_at INTEGER;")?;
            }
            let archived_at_exists: bool = transaction.query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('study_cards') WHERE name='archived_at')",
                [],
                |row| row.get(0),
            )?;
            if !archived_at_exists {
                transaction
                    .execute_batch("ALTER TABLE study_cards ADD COLUMN archived_at INTEGER;")?;
            }
            transaction.execute_batch(
                "CREATE INDEX IF NOT EXISTS study_cards_active_due_idx ON study_cards(profile_id, suspended_at, archived_at, due_at, id);",
            )?;
        }
        transaction.execute_batch("PRAGMA user_version=29;")?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 30 {
        let transaction = connection.unchecked_transaction()?;
        let assertions_exists: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge_assertions')",
            [],
            |row| row.get(0),
        )?;
        if assertions_exists {
            transaction.execute_batch(
                "CREATE TABLE IF NOT EXISTS knowledge_assertion_conflicts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                    assertion_a_id INTEGER NOT NULL REFERENCES knowledge_assertions(id) ON DELETE CASCADE,
                    assertion_b_id INTEGER NOT NULL REFERENCES knowledge_assertions(id) ON DELETE CASCADE,
                    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
                    winning_assertion_id INTEGER REFERENCES knowledge_assertions(id) ON DELETE SET NULL,
                    resolution_note TEXT NOT NULL DEFAULT '' CHECK(length(resolution_note)<=500),
                    created_at INTEGER NOT NULL,
                    resolved_at INTEGER,
                    CHECK(assertion_a_id < assertion_b_id),
                    UNIQUE(assertion_a_id, assertion_b_id)
                 );
                 CREATE INDEX IF NOT EXISTS knowledge_assertion_conflicts_game_idx ON knowledge_assertion_conflicts(game_sha256, status, id DESC);",
            )?;
        }
        let dialogs_exists: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='dialogs')",
            [],
            |row| row.get(0),
        )?;
        let speaker_profiles_exists: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='speaker_profiles')",
            [],
            |row| row.get(0),
        )?;
        if dialogs_exists && speaker_profiles_exists {
            transaction.execute_batch(
                "CREATE TABLE IF NOT EXISTS dialog_speaker_assignment_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    game_sha256 TEXT NOT NULL CHECK(length(game_sha256)=64),
                    dialog_id INTEGER NOT NULL REFERENCES dialogs(id) ON DELETE CASCADE,
                    previous_speaker_profile_id INTEGER REFERENCES speaker_profiles(id) ON DELETE SET NULL,
                    new_speaker_profile_id INTEGER REFERENCES speaker_profiles(id) ON DELETE SET NULL,
                    changed_at INTEGER NOT NULL
                 );
                 CREATE INDEX IF NOT EXISTS dialog_speaker_history_game_idx ON dialog_speaker_assignment_history(game_sha256, dialog_id, id DESC);",
            )?;
        }
        transaction.execute_batch("PRAGMA user_version=30;")?;
        transaction.commit()?;
    }
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 31 {
        let entities_exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge_entities')",
            [],
            |row| row.get(0),
        )?;
        if entities_exists {
            connection.execute_batch("PRAGMA legacy_alter_table=ON; PRAGMA foreign_keys=OFF;")?;
            let migration = (|| {
                let transaction = connection.unchecked_transaction()?;
                let profile_col_exists: bool = transaction.query_row(
                    "SELECT EXISTS(SELECT 1 FROM pragma_table_info('knowledge_entities') WHERE name='profile_id')",
                    [],
                    |row| row.get(0),
                )?;
                if !profile_col_exists {
                    transaction.execute_batch(
                        "ALTER TABLE knowledge_entities RENAME TO knowledge_entities_v30;
                         CREATE TABLE knowledge_entities (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            profile_id TEXT NOT NULL DEFAULT 'default' CHECK(length(profile_id) BETWEEN 1 AND 64),
                            game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE,
                            entity_type TEXT NOT NULL CHECK(entity_type IN ('character','place','item','mission','event','term')),
                            canonical_name TEXT NOT NULL CHECK(length(canonical_name) BETWEEN 1 AND 100),
                            aliases TEXT NOT NULL DEFAULT '[]',
                            created_at INTEGER NOT NULL,
                            UNIQUE(profile_id, game_sha256, entity_type, canonical_name)
                         );
                         INSERT INTO knowledge_entities (id, profile_id, game_sha256, entity_type, canonical_name, aliases, created_at)
                            SELECT id, 'default', game_sha256, entity_type, canonical_name, aliases, created_at FROM knowledge_entities_v30;
                         DROP TABLE knowledge_entities_v30;",
                    )?;
                }
                let assertions_exists: bool = transaction.query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge_assertions')",
                    [],
                    |row| row.get(0),
                )?;
                if assertions_exists {
                    let has_profile: bool = transaction.query_row(
                        "SELECT EXISTS(SELECT 1 FROM pragma_table_info('knowledge_assertions') WHERE name='profile_id')",
                        [],
                        |row| row.get(0),
                    )?;
                    if !has_profile {
                        transaction.execute_batch(
                            "ALTER TABLE knowledge_assertions ADD COLUMN profile_id TEXT NOT NULL DEFAULT 'default';",
                        )?;
                    }
                    let has_branch: bool = transaction.query_row(
                        "SELECT EXISTS(SELECT 1 FROM pragma_table_info('knowledge_assertions') WHERE name='branch_id')",
                        [],
                        |row| row.get(0),
                    )?;
                    if !has_branch {
                        transaction.execute_batch(
                            "ALTER TABLE knowledge_assertions ADD COLUMN branch_id TEXT NOT NULL DEFAULT 'main';",
                        )?;
                    }
                }
                let speakers_exists: bool = transaction.query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='speaker_profiles')",
                    [],
                    |row| row.get(0),
                )?;
                if speakers_exists {
                    let has_speaker_profile: bool = transaction.query_row(
                        "SELECT EXISTS(SELECT 1 FROM pragma_table_info('speaker_profiles') WHERE name='profile_id')",
                        [],
                        |row| row.get(0),
                    )?;
                    if !has_speaker_profile {
                        transaction.execute_batch(
                            "DROP TRIGGER IF EXISTS speaker_assignment_same_game_insert;
                             DROP TRIGGER IF EXISTS speaker_assignment_same_game_update;
                             ALTER TABLE speaker_profiles RENAME TO speaker_profiles_v30;
                             CREATE TABLE speaker_profiles (
                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                profile_id TEXT NOT NULL DEFAULT 'default' CHECK(length(profile_id) BETWEEN 1 AND 64),
                                game_sha256 TEXT NOT NULL REFERENCES games(sha256) ON DELETE CASCADE,
                                entity_id INTEGER NOT NULL REFERENCES knowledge_entities(id) ON DELETE CASCADE,
                                pronouns TEXT,
                                honorifics TEXT,
                                formality TEXT,
                                contractions TEXT,
                                dialect TEXT,
                                recurring_expressions TEXT NOT NULL DEFAULT '[]',
                                updated_at INTEGER NOT NULL,
                                UNIQUE(profile_id, game_sha256, entity_id)
                             );
                             INSERT INTO speaker_profiles (id, profile_id, game_sha256, entity_id, pronouns, honorifics, formality, contractions, dialect, recurring_expressions, updated_at)
                                SELECT id, 'default', game_sha256, entity_id, pronouns, honorifics, formality, contractions, dialect, recurring_expressions, updated_at FROM speaker_profiles_v30;
                             DROP TABLE speaker_profiles_v30;
                             CREATE TRIGGER speaker_assignment_same_game_insert BEFORE INSERT ON dialog_speaker_assignments
                             WHEN (SELECT game_sha256 FROM dialogs WHERE id=NEW.dialog_id) != (SELECT game_sha256 FROM speaker_profiles WHERE id=NEW.speaker_profile_id)
                             BEGIN SELECT RAISE(ABORT,'speaker assignment must stay within one game'); END;
                             CREATE TRIGGER speaker_assignment_same_game_update BEFORE UPDATE ON dialog_speaker_assignments
                             WHEN (SELECT game_sha256 FROM dialogs WHERE id=NEW.dialog_id) != (SELECT game_sha256 FROM speaker_profiles WHERE id=NEW.speaker_profile_id)
                             BEGIN SELECT RAISE(ABORT,'speaker assignment must stay within one game'); END;",
                        )?;
                    }
                }
                let conflicts_exists: bool = transaction.query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge_assertion_conflicts')",
                    [],
                    |row| row.get(0),
                )?;
                if conflicts_exists {
                    let has_conflict_profile: bool = transaction.query_row(
                        "SELECT EXISTS(SELECT 1 FROM pragma_table_info('knowledge_assertion_conflicts') WHERE name='profile_id')",
                        [],
                        |row| row.get(0),
                    )?;
                    if !has_conflict_profile {
                        transaction.execute_batch(
                            "ALTER TABLE knowledge_assertion_conflicts ADD COLUMN profile_id TEXT NOT NULL DEFAULT 'default';",
                        )?;
                    }
                }
                let history_exists: bool = transaction.query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='dialog_speaker_assignment_history')",
                    [],
                    |row| row.get(0),
                )?;
                if history_exists {
                    let has_history_profile: bool = transaction.query_row(
                        "SELECT EXISTS(SELECT 1 FROM pragma_table_info('dialog_speaker_assignment_history') WHERE name='profile_id')",
                        [],
                        |row| row.get(0),
                    )?;
                    if !has_history_profile {
                        transaction.execute_batch(
                            "ALTER TABLE dialog_speaker_assignment_history ADD COLUMN profile_id TEXT NOT NULL DEFAULT 'default';",
                        )?;
                    }
                }
                transaction.execute_batch("PRAGMA user_version=31;")?;
                transaction.commit()
            })();
            let fk =
                connection.execute_batch("PRAGMA foreign_keys=ON; PRAGMA legacy_alter_table=OFF;");
            migration?;
            fk?;
        } else {
            connection.execute_batch("PRAGMA user_version=31;")?;
        }
    }
    Ok(())
}
