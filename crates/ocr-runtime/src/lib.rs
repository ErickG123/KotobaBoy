use std::{
    env,
    fs::{self, File},
    io::{BufRead, BufReader, BufWriter, Write},
    path::{Path, PathBuf},
    process::{Child, ChildStdin, Command, Stdio},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU64, Ordering},
        mpsc::{self, Receiver},
    },
    thread,
    time::{Duration, Instant},
};

pub mod extraction;

const PROTOCOL_VERSION: u32 = 1;
const MAX_IMAGE_BYTES: usize = 8 * 1024 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(90);

#[derive(Debug)]
pub enum OcrError {
    NotConfigured,
    Busy,
    InvalidImage(String),
    Io(std::io::Error),
    Worker(String),
    Timeout,
    Cancelled,
}

impl std::fmt::Display for OcrError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::NotConfigured => f.write_str(
                "OCR local não configurado; consulte scripts/setup-ocr.ps1 e KOTOBA_OCR_*",
            ),
            Self::Busy => f.write_str("OCR já está processando uma captura"),
            Self::InvalidImage(message) | Self::Worker(message) => f.write_str(message),
            Self::Io(error) => write!(f, "OCR local: {error}"),
            Self::Timeout => f.write_str("OCR excedeu o timeout e o worker foi reiniciado"),
            Self::Cancelled => f.write_str("OCR cancelado pelo usuário"),
        }
    }
}

impl std::error::Error for OcrError {}

impl From<std::io::Error> for OcrError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error)
    }
}

/// A reservation acquired before scheduling blocking OCR work. This keeps
/// repeated IPC requests from filling the async runtime's blocking queue.
pub struct OcrJobPermit(Arc<RuntimeInner>);

impl Drop for OcrJobPermit {
    fn drop(&mut self) {
        self.0.in_flight.store(false, Ordering::Release);
    }
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrResult {
    pub text: String,
    pub model_revision: String,
    pub elapsed_ms: u64,
}

#[derive(serde::Serialize)]
struct OcrRequest {
    version: u32,
    id: String,
    #[serde(rename = "imagePath")]
    image_path: String,
}

#[derive(serde::Deserialize)]
struct WorkerResponse {
    version: u32,
    id: String,
    ok: bool,
    text: Option<String>,
    #[serde(rename = "modelRevision")]
    model_revision: Option<String>,
    error: Option<String>,
}

struct Configuration {
    python: PathBuf,
    worker: PathBuf,
    model: PathBuf,
    temp: PathBuf,
}

struct WorkerProcess {
    child: Child,
    stdin: BufWriter<ChildStdin>,
    responses: Receiver<String>,
}

impl Drop for WorkerProcess {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[derive(Clone)]
pub struct OcrRuntime(Arc<RuntimeInner>);

struct RuntimeInner {
    configuration: Option<Configuration>,
    worker: Mutex<Option<WorkerProcess>>,
    in_flight: AtomicBool,
    next_id: AtomicU64,
    cancel_generation: AtomicU64,
}

impl OcrRuntime {
    pub fn from_environment(temp: PathBuf) -> Self {
        let configuration = Some(Configuration {
            python: PathBuf::from(env::var_os("KOTOBA_OCR_PYTHON").unwrap_or_default()),
            worker: PathBuf::from(env::var_os("KOTOBA_OCR_WORKER").unwrap_or_default()),
            model: PathBuf::from(env::var_os("KOTOBA_MANGA_OCR_MODEL").unwrap_or_default()),
            temp,
        })
        .filter(|config| {
            config.python.is_file()
                && config.worker.is_file()
                && config.model.join("pytorch_model.bin").is_file()
        });
        Self(Arc::new(RuntimeInner {
            configuration,
            worker: Mutex::new(None),
            in_flight: AtomicBool::new(false),
            next_id: AtomicU64::new(1),
            cancel_generation: AtomicU64::new(0),
        }))
    }

    pub fn is_configured(&self) -> bool {
        self.0.configuration.is_some()
    }

    pub fn cancel(&self) {
        self.0.cancel_generation.fetch_add(1, Ordering::AcqRel);
    }

    pub fn reserve(&self) -> Result<OcrJobPermit, OcrError> {
        if self.0.configuration.is_none() {
            return Err(OcrError::NotConfigured);
        }
        self.0
            .in_flight
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .map_err(|_| OcrError::Busy)?;
        Ok(OcrJobPermit(Arc::clone(&self.0)))
    }

    pub fn recognize_png(&self, png: &[u8]) -> Result<OcrResult, OcrError> {
        self.recognize_png_reserved(png, self.reserve()?)
    }

    pub fn recognize_png_reserved(
        &self,
        png: &[u8],
        permit: OcrJobPermit,
    ) -> Result<OcrResult, OcrError> {
        if !Arc::ptr_eq(&self.0, &permit.0) {
            return Err(OcrError::Worker(
                "reserva OCR pertence a outra instância".into(),
            ));
        }
        let generation = self.0.cancel_generation.load(Ordering::Acquire);
        let config = self
            .0
            .configuration
            .as_ref()
            .ok_or(OcrError::NotConfigured)?;
        if png.len() < 24 || png.len() > MAX_IMAGE_BYTES || !png.starts_with(b"\x89PNG\r\n\x1a\n") {
            return Err(OcrError::InvalidImage(
                "captura PNG vazia, inválida ou acima de 8 MiB".into(),
            ));
        }
        let width_bytes: [u8; 4] = png
            .get(16..20)
            .and_then(|value| value.try_into().ok())
            .ok_or_else(|| OcrError::InvalidImage("PNG sem largura válida".into()))?;
        let height_bytes: [u8; 4] = png
            .get(20..24)
            .and_then(|value| value.try_into().ok())
            .ok_or_else(|| OcrError::InvalidImage("PNG sem altura válida".into()))?;
        let width = u32::from_be_bytes(width_bytes);
        let height = u32::from_be_bytes(height_bytes);
        if width == 0 || height == 0 || u64::from(width) * u64::from(height) > 16_000_000 {
            return Err(OcrError::InvalidImage(
                "dimensões da captura excedem o limite local".into(),
            ));
        }
        let _permit = permit;
        fs::create_dir_all(&config.temp)?;
        let id = self.0.next_id.fetch_add(1, Ordering::Relaxed);
        let image_path = config.temp.join(format!("capture-{id}.png"));
        let mut file = File::create(&image_path)?;
        file.write_all(png)?;
        file.sync_all()?;
        drop(file);

        let result = self.send_request(config, id, &image_path, generation);
        let _ = fs::remove_file(&image_path);
        result
    }

    fn send_request(
        &self,
        config: &Configuration,
        id: u64,
        image_path: &Path,
        generation: u64,
    ) -> Result<OcrResult, OcrError> {
        let existing_process = {
            let mut worker_guard = self
                .0
                .worker
                .lock()
                .map_err(|_| OcrError::Worker("lock do worker OCR indisponível".into()))?;
            worker_guard.take()
        };
        let mut process = match existing_process {
            Some(process) => process,
            None => spawn_worker(config)?,
        };
        let started = Instant::now();
        let request = OcrRequest {
            version: PROTOCOL_VERSION,
            id: id.to_string(),
            image_path: image_path.to_string_lossy().into_owned(),
        };
        serde_json::to_writer(&mut process.stdin, &request)
            .map_err(|error| OcrError::Worker(error.to_string()))?;
        process.stdin.write_all(b"\n")?;
        process.stdin.flush()?;
        let deadline = Instant::now() + REQUEST_TIMEOUT;
        let line = loop {
            if self.0.cancel_generation.load(Ordering::Acquire) != generation {
                return Err(OcrError::Cancelled);
            }
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                return Err(OcrError::Timeout);
            }
            match process
                .responses
                .recv_timeout(remaining.min(Duration::from_millis(100)))
            {
                Ok(line) => break line,
                Err(mpsc::RecvTimeoutError::Timeout) => continue,
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    return Err(OcrError::Worker(
                        "worker OCR encerrou inesperadamente e será reiniciado".into(),
                    ));
                }
            }
        };
        let response: WorkerResponse = serde_json::from_str(&line)
            .map_err(|error| OcrError::Worker(format!("resposta OCR inválida: {error}")))?;
        if response.version != PROTOCOL_VERSION || response.id != id.to_string() {
            return Err(OcrError::Worker(
                "resposta OCR fora de ordem ou versão incompatível".into(),
            ));
        }
        let result = if !response.ok {
            Err(OcrError::Worker(
                response.error.unwrap_or_else(|| "worker OCR falhou".into()),
            ))
        } else {
            Ok(OcrResult {
                text: response
                    .text
                    .ok_or_else(|| OcrError::Worker("resposta OCR sem texto".into()))?,
                model_revision: response
                    .model_revision
                    .ok_or_else(|| OcrError::Worker("resposta OCR sem revisão do modelo".into()))?,
                elapsed_ms: started.elapsed().as_millis().min(u64::MAX as u128) as u64,
            })
        };
        if result.is_ok() {
            let mut worker_guard = self
                .0
                .worker
                .lock()
                .map_err(|_| OcrError::Worker("lock do worker OCR indisponível".into()))?;
            *worker_guard = Some(process);
        }
        result
    }
}

fn spawn_worker(config: &Configuration) -> Result<WorkerProcess, OcrError> {
    let (responses, response_receiver) = mpsc::channel();
    let mut child = Command::new(&config.python)
        .arg(&config.worker)
        .env("KOTOBA_OCR_TEMP_DIR", &config.temp)
        .env("KOTOBA_MANGA_OCR_MODEL", &config.model)
        .env("HF_HUB_OFFLINE", "1")
        .env("HF_HUB_DISABLE_TELEMETRY", "1")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()?;
    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| OcrError::Worker("stdin do worker ausente".into()))?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| OcrError::Worker("stdout do worker ausente".into()))?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| OcrError::Worker("stderr do worker ausente".into()))?;
    thread::Builder::new()
        .name("kotobaboy-ocr-stdout".into())
        .spawn(move || {
            for line in BufReader::new(stdout).lines() {
                match line {
                    Ok(value) => {
                        if responses.send(value).is_err() {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }
        })
        .map_err(OcrError::Io)?;
    thread::Builder::new()
        .name("kotobaboy-ocr-stderr".into())
        .spawn(move || {
            // Third-party OCR libraries can include local model/image paths in diagnostics.
            // Drain stderr to prevent a full pipe, but never forward its contents to app logs.
            let mut output = BufReader::new(stderr);
            let _ = std::io::copy(&mut output, &mut std::io::sink());
        })
        .map_err(OcrError::Io)?;
    Ok(WorkerProcess {
        child,
        stdin: BufWriter::new(stdin),
        responses: response_receiver,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reports_unconfigured_worker_and_rejects_invalid_images() {
        let runtime = OcrRuntime(Arc::new(RuntimeInner {
            configuration: None,
            worker: Mutex::new(None),
            in_flight: AtomicBool::new(false),
            next_id: AtomicU64::new(1),
            cancel_generation: AtomicU64::new(0),
        }));
        assert!(matches!(
            runtime.recognize_png(b""),
            Err(OcrError::NotConfigured)
        ));
    }

    #[test]
    fn rejects_non_png_without_spawning_python() {
        let runtime = OcrRuntime(Arc::new(RuntimeInner {
            configuration: Some(Configuration {
                python: PathBuf::from("not-run"),
                worker: PathBuf::from("not-run"),
                model: PathBuf::from("not-run"),
                temp: env::temp_dir(),
            }),
            worker: Mutex::new(None),
            in_flight: AtomicBool::new(false),
            next_id: AtomicU64::new(1),
            cancel_generation: AtomicU64::new(0),
        }));
        assert!(matches!(
            runtime.recognize_png(b"not a png"),
            Err(OcrError::InvalidImage(_))
        ));
    }

    #[test]
    fn reservation_is_single_flight_across_runtime_clones_and_released_on_drop() {
        let runtime = OcrRuntime(Arc::new(RuntimeInner {
            configuration: Some(Configuration {
                python: PathBuf::from("not-run"),
                worker: PathBuf::from("not-run"),
                model: PathBuf::from("not-run"),
                temp: env::temp_dir(),
            }),
            worker: Mutex::new(None),
            in_flight: AtomicBool::new(false),
            next_id: AtomicU64::new(1),
            cancel_generation: AtomicU64::new(0),
        }));
        let clone = runtime.clone();
        let permit = runtime.reserve().expect("first OCR reservation");
        assert!(matches!(clone.reserve(), Err(OcrError::Busy)));
        drop(permit);
        assert!(clone.reserve().is_ok());
    }
}
