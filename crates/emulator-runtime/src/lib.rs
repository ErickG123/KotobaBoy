use std::{
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};

use audio_engine::{AudioEngine, AudioOutputStatus};
use emulator_contracts::{
    AudioDiagnostics, EmulatorError, EmulatorStatus, FrameSnapshot, Platform, RomIdentity,
    SessionState,
};
use emulator_mgba::MgbaCore;

const COMMAND_QUEUE_CAPACITY: usize = 16;
const DEFAULT_FRAME_PERIOD: Duration = Duration::from_millis(17);
const AUDIO_CHANNELS: usize = 2;

#[derive(Default)]
struct AudioCounters {
    produced_frames: AtomicU64,
    non_silent_samples: AtomicU64,
}

pub struct EmulatorRuntime {
    sender: mpsc::SyncSender<Command>,
    status: Arc<Mutex<EmulatorStatus>>,
    latest_frame: Arc<Mutex<Option<FrameSnapshot>>>,
    audio_counters: Arc<AudioCounters>,
    audio_output_status: AudioOutputStatus,
}

enum Command {
    Load {
        platform: Platform,
        bytes: Vec<u8>,
        identity: RomIdentity,
        reply: mpsc::SyncSender<Result<(), EmulatorError>>,
    },
    Pause(mpsc::SyncSender<Result<(), EmulatorError>>),
    Resume(mpsc::SyncSender<Result<(), EmulatorError>>),
    Reset(mpsc::SyncSender<Result<(), EmulatorError>>),
    SetKeys(u32, mpsc::SyncSender<Result<(), EmulatorError>>),
    SaveState(mpsc::SyncSender<Result<Vec<u8>, EmulatorError>>),
    LoadState(Vec<u8>, mpsc::SyncSender<Result<(), EmulatorError>>),
    SaveSram(mpsc::SyncSender<Result<Vec<u8>, EmulatorError>>),
    LoadSram(Vec<u8>, mpsc::SyncSender<Result<(), EmulatorError>>),
    Stop,
}

impl EmulatorRuntime {
    pub fn start() -> Self {
        let (sender, receiver) = mpsc::sync_channel(COMMAND_QUEUE_CAPACITY);
        let status = Arc::new(Mutex::new(EmulatorStatus {
            state: SessionState::Idle,
            rom: None,
            frame_sequence: 0,
            last_error: None,
        }));
        let latest_frame = Arc::new(Mutex::new(None));
        let audio_counters = Arc::new(AudioCounters::default());
        let audio_output_status = AudioOutputStatus::default();
        let thread_status = Arc::clone(&status);
        let thread_frame = Arc::clone(&latest_frame);
        let thread_audio_counters = Arc::clone(&audio_counters);
        let thread_audio_output_status = audio_output_status.clone();
        thread::Builder::new()
            .name("kotobaboy-emulator".into())
            .spawn(move || {
                worker_loop(
                    receiver,
                    thread_status,
                    thread_frame,
                    thread_audio_counters,
                    thread_audio_output_status,
                )
            })
            .expect("failed to start emulator runtime thread");
        Self {
            sender,
            status,
            latest_frame,
            audio_counters,
            audio_output_status,
        }
    }

    pub fn status(&self) -> EmulatorStatus {
        self.status
            .lock()
            .map(|state| state.clone())
            .unwrap_or_else(|_| EmulatorStatus {
                state: SessionState::Error,
                rom: None,
                frame_sequence: 0,
                last_error: Some("runtime status lock poisoned".into()),
            })
    }

    pub fn take_latest_frame(&self) -> Option<FrameSnapshot> {
        self.latest_frame
            .lock()
            .ok()
            .and_then(|mut frame| frame.take())
    }

    pub fn audio_diagnostics(&self) -> AudioDiagnostics {
        let output = self.audio_output_status.diagnostics();
        AudioDiagnostics {
            sample_rate_hz: MgbaCore::audio_sample_rate_hz(),
            channels: AUDIO_CHANNELS as u8,
            produced_frames: self.audio_counters.produced_frames.load(Ordering::Relaxed),
            dropped_frames: output.dropped_frames,
            non_silent_samples: self
                .audio_counters
                .non_silent_samples
                .load(Ordering::Relaxed),
            device_name: output.device_name,
            output_sample_rate_hz: output.sample_rate_hz,
            output_channels: output.channels,
            stream_active: output.stream_active,
            callback_frames: output.callback_frames,
            underrun_frames: output.underrun_frames,
            buffer_capacity_frames: output.buffer_capacity_frames,
            buffer_occupancy_frames: output.buffer_occupancy_frames,
            output_error: output.error,
        }
    }

    pub fn set_audio_volume(&self, volume: f32) {
        self.audio_output_status.set_volume(volume);
    }

    pub fn set_audio_muted(&self, muted: bool) {
        self.audio_output_status.set_muted(muted);
    }

    pub fn load_rom(
        &self,
        platform: Platform,
        bytes: Vec<u8>,
        identity: RomIdentity,
    ) -> Result<(), EmulatorError> {
        self.request(|reply| Command::Load {
            platform,
            bytes,
            identity,
            reply,
        })
    }

    pub fn pause(&self) -> Result<(), EmulatorError> {
        self.request(Command::Pause)
    }
    pub fn resume(&self) -> Result<(), EmulatorError> {
        self.request(Command::Resume)
    }
    pub fn reset(&self) -> Result<(), EmulatorError> {
        self.request(Command::Reset)
    }
    pub fn set_keys(&self, keys: u32) -> Result<(), EmulatorError> {
        self.request(|reply| Command::SetKeys(keys, reply))
    }

    pub fn save_state(&self) -> Result<Vec<u8>, EmulatorError> {
        let (reply_tx, reply_rx) = mpsc::sync_channel(1);
        self.sender
            .try_send(Command::SaveState(reply_tx))
            .map_err(map_send_error)?;
        reply_rx
            .recv_timeout(Duration::from_secs(3))
            .map_err(|_| EmulatorError::RuntimeStopped)?
    }

    pub fn load_state(&self, bytes: Vec<u8>) -> Result<(), EmulatorError> {
        self.request(|reply| Command::LoadState(bytes, reply))
    }

    pub fn save_sram(&self) -> Result<Vec<u8>, EmulatorError> {
        let (tx, rx) = mpsc::sync_channel(1);
        self.sender
            .try_send(Command::SaveSram(tx))
            .map_err(map_send_error)?;
        rx.recv_timeout(Duration::from_secs(3))
            .map_err(|_| EmulatorError::RuntimeStopped)?
    }

    pub fn load_sram(&self, bytes: Vec<u8>) -> Result<(), EmulatorError> {
        self.request(|reply| Command::LoadSram(bytes, reply))
    }

    fn request(
        &self,
        command: impl FnOnce(mpsc::SyncSender<Result<(), EmulatorError>>) -> Command,
    ) -> Result<(), EmulatorError> {
        let (reply_tx, reply_rx) = mpsc::sync_channel(1);
        self.sender
            .try_send(command(reply_tx))
            .map_err(map_send_error)?;
        reply_rx
            .recv_timeout(Duration::from_secs(3))
            .map_err(|_| EmulatorError::RuntimeStopped)?
    }
}

fn map_send_error<T>(error: mpsc::TrySendError<T>) -> EmulatorError {
    match error {
        mpsc::TrySendError::Full(_) => {
            EmulatorError::CoreUnavailable("fila de comandos cheia".into())
        }
        mpsc::TrySendError::Disconnected(_) => EmulatorError::RuntimeStopped,
    }
}

impl Drop for EmulatorRuntime {
    fn drop(&mut self) {
        let _ = self.sender.send(Command::Stop);
    }
}

fn worker_loop(
    receiver: mpsc::Receiver<Command>,
    status: Arc<Mutex<EmulatorStatus>>,
    latest_frame: Arc<Mutex<Option<FrameSnapshot>>>,
    audio_counters: Arc<AudioCounters>,
    audio_output_status: AudioOutputStatus,
) {
    let mut audio_engine = AudioEngine::open(
        MgbaCore::audio_sample_rate_hz(),
        audio_output_status.clone(),
    )
    .ok();
    let mut core: Option<MgbaCore> = None;
    let mut frame_period = DEFAULT_FRAME_PERIOD;
    let mut next_frame = Instant::now() + frame_period;
    loop {
        let current_state = status
            .lock()
            .map(|value| value.state)
            .unwrap_or(SessionState::Error);
        let timeout = if current_state == SessionState::Running {
            next_frame.saturating_duration_since(Instant::now())
        } else {
            Duration::from_secs(24 * 60 * 60)
        };
        match receiver.recv_timeout(timeout) {
            Ok(Command::Stop) | Err(mpsc::RecvTimeoutError::Disconnected) => {
                if let Ok(mut value) = status.lock() {
                    value.state = SessionState::Stopping;
                }
                if let Some(audio) = audio_engine.as_ref() {
                    audio.set_active(false);
                }
                break;
            }
            Ok(command) => handle_command(
                command,
                &mut core,
                &status,
                &latest_frame,
                &mut audio_engine,
                &mut next_frame,
                &mut frame_period,
            ),
            Err(mpsc::RecvTimeoutError::Timeout) => {
                if let Some(active_core) = core.as_mut() {
                    match active_core.run_frame() {
                        Ok(frame) => {
                            if let Ok(samples) = active_core.read_audio() {
                                audio_counters.produced_frames.fetch_add(
                                    (samples.len() / AUDIO_CHANNELS) as u64,
                                    Ordering::Relaxed,
                                );
                                audio_counters.non_silent_samples.fetch_add(
                                    samples.iter().filter(|sample| **sample != 0).count() as u64,
                                    Ordering::Relaxed,
                                );
                                if let Some(audio) = audio_engine.as_mut() {
                                    audio.push_i16(&samples);
                                }
                            }
                            if let Ok(mut value) = status.lock() {
                                value.frame_sequence = frame.sequence;
                            }
                            if let Ok(mut slot) = latest_frame.lock() {
                                *slot = Some(frame);
                            }
                        }
                        Err(error) => set_error(&status, error),
                    }
                }
                next_frame += frame_period;
                let now = Instant::now();
                if next_frame < now {
                    next_frame = now + frame_period;
                }
            }
        }
    }
    if let Some(audio) = audio_engine.as_ref() {
        audio.set_active(false);
    }
    core.take();
    if let Ok(mut value) = status.lock() {
        value.state = SessionState::Idle;
    }
}

fn handle_command(
    command: Command,
    core: &mut Option<MgbaCore>,
    status: &Arc<Mutex<EmulatorStatus>>,
    latest_frame: &Arc<Mutex<Option<FrameSnapshot>>>,
    audio_engine: &mut Option<AudioEngine>,
    next_frame: &mut Instant,
    frame_period: &mut Duration,
) {
    match command {
        Command::Load {
            platform,
            bytes,
            identity,
            reply,
        } => {
            if let Ok(mut value) = status.lock() {
                value.state = SessionState::Loading;
                value.last_error = None;
            }
            let result = MgbaCore::new(platform).and_then(|mut new_core| {
                new_core.load_rom(&bytes)?;
                *frame_period = new_core.frame_period()?;
                *core = Some(new_core);
                Ok(())
            });
            match result {
                Ok(()) => {
                    if let Some(audio) = audio_engine.as_ref() {
                        audio.flush();
                        audio.set_active(true);
                    }
                    if let Ok(mut value) = status.lock() {
                        value.state = SessionState::Running;
                        value.rom = Some(identity);
                        value.frame_sequence = 0;
                        value.last_error = None;
                    }
                    if let Ok(mut frame) = latest_frame.lock() {
                        *frame = None;
                    }
                    *next_frame = Instant::now() + *frame_period;
                    let _ = reply.try_send(Ok(()));
                }
                Err(error) => {
                    set_error(status, error.clone());
                    let _ = reply.try_send(Err(error));
                }
            }
        }
        Command::Pause(reply) => {
            let result = transition(status, SessionState::Paused, SessionState::Running);
            if result.is_ok()
                && let Some(audio) = audio_engine.as_ref()
            {
                audio.set_active(false);
            }
            let _ = reply.try_send(result);
        }
        Command::Resume(reply) => {
            let result = transition(status, SessionState::Running, SessionState::Paused);
            if result.is_ok() {
                *next_frame = Instant::now() + *frame_period;
                if let Some(audio) = audio_engine.as_ref() {
                    audio.flush();
                    audio.set_active(true);
                }
            }
            let _ = reply.try_send(result);
        }
        Command::Reset(reply) => {
            let result = if let Some(active_core) = core.as_mut() {
                active_core.reset()
            } else {
                Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()))
            };
            if result.is_ok() {
                if let Some(audio) = audio_engine.as_ref() {
                    audio.flush();
                }
                if let Ok(mut value) = status.lock() {
                    value.frame_sequence = 0;
                }
                if let Ok(mut frame) = latest_frame.lock() {
                    *frame = None;
                }
                *next_frame = Instant::now() + *frame_period;
            }
            let _ = reply.try_send(result);
        }
        Command::SetKeys(keys, reply) => {
            let result = core.as_mut().map_or_else(
                || Err(EmulatorError::InvalidState("nenhuma ROM carregada".into())),
                |active_core| active_core.set_keys(keys),
            );
            let _ = reply.try_send(result);
        }
        Command::SaveState(reply) => {
            let result = core
                .as_mut()
                .ok_or_else(|| EmulatorError::InvalidState("nenhuma ROM carregada".into()))
                .and_then(MgbaCore::save_state);
            let _ = reply.try_send(result);
        }
        Command::LoadState(bytes, reply) => {
            let result = core
                .as_mut()
                .ok_or_else(|| EmulatorError::InvalidState("nenhuma ROM carregada".into()))
                .and_then(|active_core| active_core.load_state(&bytes));
            if result.is_ok()
                && let Ok(mut frame) = latest_frame.lock()
            {
                *frame = None;
            }
            if result.is_ok()
                && let Some(audio) = audio_engine.as_ref()
            {
                audio.flush();
            }
            let _ = reply.try_send(result);
        }
        Command::SaveSram(reply) => {
            let result = core
                .as_mut()
                .ok_or_else(|| EmulatorError::InvalidState("nenhuma ROM carregada".into()))
                .and_then(MgbaCore::save_sram);
            let _ = reply.try_send(result);
        }
        Command::LoadSram(bytes, reply) => {
            let result = core
                .as_mut()
                .ok_or_else(|| EmulatorError::InvalidState("nenhuma ROM carregada".into()))
                .and_then(|active_core| active_core.load_sram(&bytes));
            let _ = reply.try_send(result);
        }
        Command::Stop => {}
    }
}

fn transition(
    status: &Arc<Mutex<EmulatorStatus>>,
    target: SessionState,
    required: SessionState,
) -> Result<(), EmulatorError> {
    let mut value = status.lock().map_err(|_| EmulatorError::RuntimeStopped)?;
    if value.state != required {
        return Err(EmulatorError::InvalidState(format!(
            "transição inválida de {:?}",
            value.state
        )));
    }
    value.state = target;
    Ok(())
}

fn set_error(status: &Arc<Mutex<EmulatorStatus>>, error: EmulatorError) {
    if let Ok(mut value) = status.lock() {
        value.state = SessionState::Error;
        value.last_error = Some(format!("{error:?}"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn runtime_starts_idle_and_rejects_pause_without_session() {
        let runtime = EmulatorRuntime::start();
        assert_eq!(runtime.status().state, SessionState::Idle);
        let audio = runtime.audio_diagnostics();
        assert_eq!(audio.sample_rate_hz, MgbaCore::audio_sample_rate_hz());
        assert_eq!(audio.channels, 2);
        assert_eq!(audio.produced_frames, 0);
        assert_eq!(audio.dropped_frames, 0);
        assert_eq!(audio.non_silent_samples, 0);
        assert_eq!(audio.buffer_capacity_frames, 16_384);
        assert_eq!(audio.buffer_occupancy_frames, 0);
        assert_eq!(audio.callback_frames, 0);
        assert_eq!(audio.underrun_frames, 0);
        assert!(matches!(
            runtime.pause(),
            Err(EmulatorError::InvalidState(_))
        ));
    }
}
