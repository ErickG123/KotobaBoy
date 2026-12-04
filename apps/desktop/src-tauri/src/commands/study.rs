use std::sync::{
    Mutex,
    atomic::{AtomicU64, Ordering},
};
use tauri::State;

pub(crate) mod dialogue;
pub(crate) mod japanese;
pub(crate) mod knowledge;
pub(crate) mod learning;
pub(crate) mod reading;
pub(crate) mod study_cards;
pub(crate) mod timeline;
pub(crate) mod translation;

#[tauri::command]
pub(crate) fn current_app_session(session: State<'_, AppSession>) -> Result<String, String> {
    session.current_session_id()
}

pub(crate) struct AppSession {
    pub(crate) id: String,
    next_game_session: AtomicU64,
    active_game_session: Mutex<Option<String>>,
}

impl AppSession {
    pub(crate) fn current_session_id(&self) -> Result<String, String> {
        self.active_game_session
            .lock()
            .map_err(|_| "estado da sessão indisponível".to_owned())
            .map(|active| active.clone().unwrap_or_else(|| self.id.clone()))
    }

    pub(crate) fn start_game_session(
        &self,
        storage: &kotobaboy_storage::AppStorage,
        game_sha256: &str,
    ) -> Result<(), String> {
        let mut active = self
            .active_game_session
            .lock()
            .map_err(|_| "estado da sessão indisponível".to_owned())?;
        let session_id = format!(
            "{}-game-{}",
            self.id,
            self.next_game_session.fetch_add(1, Ordering::Relaxed)
        );
        storage
            .rotate_adventure_session(active.as_deref(), &session_id, game_sha256)
            .map_err(|error| error.to_string())?;
        *active = Some(session_id);
        Ok(())
    }

    pub(crate) fn end_game_session(
        &self,
        storage: &kotobaboy_storage::AppStorage,
        reason: &str,
    ) -> Result<(), String> {
        let mut active = self
            .active_game_session
            .lock()
            .map_err(|_| "estado da sessão indisponível".to_owned())?;
        if let Some(session_id) = active.as_deref() {
            storage
                .end_adventure_session(session_id, reason)
                .map_err(|error| error.to_string())?;
        }
        *active = None;
        Ok(())
    }
}

pub(crate) fn new_app_session() -> AppSession {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    AppSession {
        id: format!("{:x}-{:x}", std::process::id(), nanos),
        next_game_session: AtomicU64::new(0),
        active_game_session: Mutex::new(None),
    }
}

#[cfg(test)]
mod adventure_session_tests {
    use super::new_app_session;
    use emulator_contracts::{Platform, RomIdentity};
    use kotobaboy_storage::AppStorage;
    use std::path::Path;

    #[test]
    fn app_session_tracks_play_session_rotation_and_explicit_close() {
        let storage = AppStorage::in_memory().unwrap();
        let game = RomIdentity {
            sha256: "a".repeat(64),
            platform: Platform::Gb,
            size_bytes: 32 * 1024,
        };
        storage
            .register_game(&game, Path::new("homebrew.gb"))
            .unwrap();
        let session = new_app_session();
        let app_id = session.id.clone();
        assert_eq!(session.current_session_id().unwrap(), app_id);

        session.start_game_session(&storage, &game.sha256).unwrap();
        let first_id = session.current_session_id().unwrap();
        assert!(first_id.starts_with(&format!("{app_id}-game-")));
        session.start_game_session(&storage, &game.sha256).unwrap();
        let second_id = session.current_session_id().unwrap();
        assert_ne!(first_id, second_id);
        session.end_game_session(&storage, "app-closed").unwrap();
        assert_eq!(session.current_session_id().unwrap(), app_id);

        let events = storage
            .list_adventure_timeline(&kotobaboy_storage::AdventureTimelineQuery {
                game_sha256: Some(game.sha256.clone()),
                profile_id: None,
                session_id: None,
                search: None,
                cursor: None,
                limit: 100,
            })
            .unwrap();
        assert_eq!(
            events
                .iter()
                .filter(|event| event.event_type == "sessionStarted")
                .count(),
            2
        );
        assert_eq!(
            events
                .iter()
                .filter(|event| event.event_type == "sessionEnded")
                .count(),
            2
        );
    }
}
