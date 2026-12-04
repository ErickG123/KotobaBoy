use std::collections::HashMap;
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::State;
use tauri_plugin_dialog::DialogExt;

const MAX_RECORDING_BYTES: u64 = 64 * 1024 * 1024;
const MAX_RECORDING_CHUNK_BYTES: usize = 1024 * 1024;

#[derive(Default)]
pub(crate) struct RecordingStorage {
    next_id: AtomicU64,
    active: Mutex<HashMap<String, RecordingWriter>>,
}

struct RecordingWriter {
    target: PathBuf,
    temporary: PathBuf,
    file: File,
    bytes_written: u64,
    header: [u8; 4],
    header_bytes: usize,
}

impl RecordingStorage {
    fn start_target(&self, target: PathBuf) -> Result<String, String> {
        if !target
            .extension()
            .and_then(|extension| extension.to_str())
            .is_some_and(|extension| extension.eq_ignore_ascii_case("webm"))
        {
            return Err("A gravacao precisa usar a extensao .webm.".into());
        }
        let mut active = self
            .active
            .lock()
            .map_err(|_| "O controle da gravacao foi perdido.".to_owned())?;
        if !active.is_empty() {
            return Err("Ja existe uma gravacao em andamento.".into());
        }
        let id = format!("recording-{}", self.next_id.fetch_add(1, Ordering::Relaxed));
        let temporary = target.with_file_name(format!(".kotobaboy.{id}.partial"));
        let file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)
            .map_err(|error| format!("Nao foi possivel criar o arquivo temporario: {error}"))?;
        active.insert(
            id.clone(),
            RecordingWriter {
                target,
                temporary,
                file,
                bytes_written: 0,
                header: [0; 4],
                header_bytes: 0,
            },
        );
        Ok(id)
    }

    fn append_chunk(&self, session_id: &str, bytes: &[u8]) -> Result<u64, String> {
        if bytes.is_empty() || bytes.len() > MAX_RECORDING_CHUNK_BYTES {
            return Err("Bloco de video vazio ou acima do limite permitido.".into());
        }
        let mut active = self
            .active
            .lock()
            .map_err(|_| "O controle da gravacao foi perdido.".to_owned())?;
        let writer = active
            .get_mut(session_id)
            .ok_or_else(|| "A gravacao nao esta mais ativa.".to_owned())?;
        let next_total = writer
            .bytes_written
            .checked_add(bytes.len() as u64)
            .filter(|total| *total <= MAX_RECORDING_BYTES)
            .ok_or_else(|| "A gravacao atingiu o limite de 64 MiB.".to_owned())?;
        let header_count = (4 - writer.header_bytes).min(bytes.len());
        writer.header[writer.header_bytes..writer.header_bytes + header_count]
            .copy_from_slice(&bytes[..header_count]);
        writer.header_bytes += header_count;
        writer
            .file
            .write_all(bytes)
            .map_err(|error| format!("Falha ao gravar o trecho WebM: {error}"))?;
        writer.bytes_written = next_total;
        Ok(next_total)
    }

    fn finish(&self, session_id: &str) -> Result<Option<String>, String> {
        let Some(mut writer) = self
            .active
            .lock()
            .map_err(|_| "O controle da gravacao foi perdido.".to_owned())?
            .remove(session_id)
        else {
            return Ok(None);
        };
        if let Err(error) = writer.file.flush().and_then(|()| writer.file.sync_all()) {
            drop(writer.file);
            let _ = fs::remove_file(&writer.temporary);
            return Err(format!("Nao foi possivel finalizar a gravacao: {error}"));
        }
        drop(writer.file);
        if writer.header_bytes != 4 || writer.header != [0x1A, 0x45, 0xDF, 0xA3] {
            let _ = fs::remove_file(&writer.temporary);
            return Err("O encoder nao produziu um cabecalho WebM valido.".into());
        }
        let backup = writer.target.with_extension("webm.bak1");
        let had_target = writer.target.exists();
        if had_target {
            if backup.exists()
                && let Err(error) = fs::remove_file(&backup)
            {
                let _ = fs::remove_file(&writer.temporary);
                return Err(format!(
                    "Nao foi possivel liberar o backup anterior: {error}"
                ));
            }
            fs::rename(&writer.target, &backup).map_err(|error| {
                format!("Nao foi possivel proteger o arquivo anterior: {error}")
            })?;
        }
        if let Err(error) = fs::rename(&writer.temporary, &writer.target) {
            if had_target {
                let _ = fs::rename(&backup, &writer.target);
            }
            let _ = fs::remove_file(&writer.temporary);
            return Err(format!(
                "Nao foi possivel finalizar o arquivo WebM: {error}"
            ));
        }
        Ok(Some(writer.target.display().to_string()))
    }

    fn cancel(&self, session_id: &str) -> Result<(), String> {
        if let Some(writer) = self
            .active
            .lock()
            .map_err(|_| "O controle da gravacao foi perdido.".to_owned())?
            .remove(session_id)
        {
            drop(writer.file);
            fs::remove_file(writer.temporary).map_err(|error| error.to_string())?;
        }
        Ok(())
    }
}

impl Drop for RecordingStorage {
    fn drop(&mut self) {
        if let Ok(active) = self.active.get_mut() {
            for (_, writer) in active.drain() {
                drop(writer.file);
                let _ = fs::remove_file(writer.temporary);
            }
        }
    }
}

#[tauri::command]
pub(crate) fn begin_video_recording(
    app: tauri::AppHandle,
    storage: State<'_, RecordingStorage>,
) -> Result<Option<String>, String> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Video WebM (sem audio)", &["webm"])
        .set_file_name("kotobaboy-gravacao.webm")
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let target = file
        .into_path()
        .map_err(|error| format!("Destino da gravacao invalido: {error}"))?;
    storage.start_target(target).map(Some)
}

#[tauri::command]
pub(crate) fn append_video_recording_chunk(
    session_id: String,
    bytes: Vec<u8>,
    storage: State<'_, RecordingStorage>,
) -> Result<u64, String> {
    storage.append_chunk(&session_id, &bytes)
}

#[tauri::command]
pub(crate) fn finish_video_recording(
    session_id: String,
    storage: State<'_, RecordingStorage>,
) -> Result<Option<String>, String> {
    storage.finish(&session_id)
}

#[tauri::command]
pub(crate) fn cancel_video_recording(
    session_id: String,
    storage: State<'_, RecordingStorage>,
) -> Result<(), String> {
    storage.cancel(&session_id)
}

#[cfg(test)]
mod recording_tests {
    use super::RecordingStorage;
    use std::fs;
    use std::sync::atomic::{AtomicU64, Ordering};

    static TEST_DIRECTORY_ID: AtomicU64 = AtomicU64::new(0);

    fn test_directory() -> std::path::PathBuf {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "kotobaboy-recording-{}-{unique}-{}",
            std::process::id(),
            TEST_DIRECTORY_ID.fetch_add(1, Ordering::Relaxed),
        ));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn webm_recording_streams_chunks_and_rotates_existing_target() {
        let directory = test_directory();
        let target = directory.join("capture.webm");
        fs::write(&target, b"previous recording").unwrap();
        let storage = RecordingStorage::default();
        let session = storage.start_target(target.clone()).unwrap();
        assert_eq!(storage.append_chunk(&session, &[0x1A, 0x45]).unwrap(), 2);
        assert_eq!(
            storage
                .append_chunk(&session, &[0xDF, 0xA3, 1, 2, 3])
                .unwrap(),
            7
        );
        assert_eq!(
            storage.finish(&session).unwrap(),
            Some(target.display().to_string())
        );
        assert_eq!(
            fs::read(&target).unwrap(),
            [0x1A, 0x45, 0xDF, 0xA3, 1, 2, 3]
        );
        assert_eq!(
            fs::read(directory.join("capture.webm.bak1")).unwrap(),
            b"previous recording"
        );
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn invalid_encoder_header_cannot_replace_target_and_cancel_removes_partial() {
        let directory = test_directory();
        let target = directory.join("capture.webm");
        fs::write(&target, b"previous").unwrap();
        let storage = RecordingStorage::default();
        let invalid = storage.start_target(target.clone()).unwrap();
        storage.append_chunk(&invalid, b"not webm").unwrap();
        assert!(storage.finish(&invalid).is_err());
        assert_eq!(fs::read(&target).unwrap(), b"previous");

        let cancelled = storage.start_target(target.clone()).unwrap();
        let temporary = target.with_file_name(format!(".kotobaboy.{cancelled}.partial"));
        assert!(temporary.exists());
        storage.cancel(&cancelled).unwrap();
        assert!(!temporary.exists());
        assert!(storage.append_chunk(&cancelled, b"late chunk").is_err());
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn recording_rejects_wrong_extension_and_overlarge_chunks() {
        let directory = test_directory();
        let storage = RecordingStorage::default();
        assert!(storage.start_target(directory.join("capture.mp4")).is_err());
        let session = storage
            .start_target(directory.join("capture.webm"))
            .unwrap();
        assert!(
            storage
                .append_chunk(&session, &vec![0; super::MAX_RECORDING_CHUNK_BYTES + 1])
                .is_err()
        );
        storage.cancel(&session).unwrap();
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn failed_finalize_removes_temporary_file_and_preserves_previous_target() {
        let directory = test_directory();
        let target = directory.join("capture.webm");
        let backup = directory.join("capture.webm.bak1");
        fs::write(&target, b"previous recording").unwrap();
        fs::create_dir(&backup).unwrap();
        let storage = RecordingStorage::default();
        let session = storage.start_target(target.clone()).unwrap();
        let temporary = target.with_file_name(format!(".kotobaboy.{session}.partial"));
        storage
            .append_chunk(&session, &[0x1A, 0x45, 0xDF, 0xA3, 1])
            .unwrap();

        assert!(storage.finish(&session).is_err());
        assert!(!temporary.exists());
        assert_eq!(fs::read(&target).unwrap(), b"previous recording");
        fs::remove_dir_all(directory).unwrap();
    }
}
