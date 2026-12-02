use std::{
    collections::VecDeque,
    sync::{Arc, Mutex, mpsc},
    thread,
    time::{Duration, Instant},
};

use emulator_contracts::{
    EmulatorError, EmulatorStatus, FrameSnapshot, Platform, RomIdentity, SessionState,
};
use emulator_mgba::MgbaCore;

const COMMAND_QUEUE_CAPACITY: usize = 16;
const DEFAULT_FRAME_PERIOD: Duration = Duration::from_millis(17);

pub struct EmulatorRuntime {
    sender: mpsc::SyncSender<Command>,
    status: Arc<Mutex<EmulatorStatus>>,
    latest_frame: Arc<Mutex<Option<FrameSnapshot>>>,
    audio_samples: Arc<Mutex<VecDeque<i16>>>,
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
        let audio_samples = Arc::new(Mutex::new(VecDeque::with_capacity(32_768)));
        let thread_status = Arc::clone(&status);
        let thread_frame = Arc::clone(&latest_frame);
        let thread_audio = Arc::clone(&audio_samples);
        thread::Builder::new()
            .name("kotobaboy-emulator".into())
            .spawn(move || worker_loop(receiver, thread_status, thread_frame, thread_audio))
            .expect("failed to start emulator runtime thread");
        Self {
            sender,
            status,
            latest_frame,
            audio_samples,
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

    pub fn take_audio_samples(&self) -> Vec<i16> {
        self.audio_samples
            .lock()
            .map(|mut queue| queue.drain(..).collect())
            .unwrap_or_default()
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
    audio_samples: Arc<Mutex<VecDeque<i16>>>,
) {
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
                break;
            }
            Ok(command) => handle_command(
                command,
                &mut core,
                &status,
                &latest_frame,
                &audio_samples,
                &mut next_frame,
                &mut frame_period,
            ),
            Err(mpsc::RecvTimeoutError::Timeout) => {
                if let Some(active_core) = core.as_mut() {
                    match active_core.run_frame() {
                        Ok(frame) => {
                            if let Ok(samples) = active_core.read_audio()
                                && let Ok(mut queue) = audio_samples.lock()
                            {
                                queue.extend(samples);
                                let overflow = queue.len().saturating_sub(65_536);
                                let discard = overflow + overflow % 2;
                                for _ in 0..discard {
                                    queue.pop_front();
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
    audio_samples: &Arc<Mutex<VecDeque<i16>>>,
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
                    if let Ok(mut samples) = audio_samples.lock() {
                        samples.clear();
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
            let _ = reply.try_send(result);
        }
        Command::Resume(reply) => {
            let result = transition(status, SessionState::Running, SessionState::Paused);
            if result.is_ok() {
                *next_frame = Instant::now() + *frame_period;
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
                if let Ok(mut samples) = audio_samples.lock() {
                    samples.clear();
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
                && let Ok(mut samples) = audio_samples.lock()
            {
                samples.clear();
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
        assert!(matches!(
            runtime.pause(),
            Err(EmulatorError::InvalidState(_))
        ));
    }
}
