use std::{
    collections::VecDeque,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU64, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};

use audio_engine::{AudioEngine, AudioOutputStatus};
use emulator_contracts::{
    AudioDiagnostics, EmulatorCheat, EmulatorError, EmulatorStatus, FrameSnapshot, Platform,
    RewindPolicy, RomIdentity, SessionState, SpeedMode,
};
use emulator_mgba::MgbaCore;

const COMMAND_QUEUE_CAPACITY: usize = 16;
const DEFAULT_FRAME_PERIOD: Duration = Duration::from_millis(17);
const AUDIO_CHANNELS: usize = 2;
const MAX_REWIND_SNAPSHOT_BYTES: usize = 64 * 1024 * 1024;

#[derive(Default)]
struct AudioCounters {
    produced_frames: AtomicU64,
    non_silent_samples: AtomicU64,
}

struct FrameSchedule {
    period: Duration,
    base_period: Duration,
    speed_mode: SpeedMode,
    next_frame: Instant,
}

struct RewindSnapshot {
    frame_sequence: u64,
    state: Vec<u8>,
}

#[derive(Default)]
struct RewindBuffer {
    snapshots: VecDeque<RewindSnapshot>,
    bytes_used: usize,
}

impl RewindBuffer {
    fn clear(&mut self) {
        self.snapshots.clear();
        self.bytes_used = 0;
    }

    fn capture(
        &mut self,
        frame_sequence: u64,
        state: Vec<u8>,
        max_snapshots: usize,
        max_bytes: usize,
    ) {
        if state.is_empty() || state.len() > max_bytes || state.len() > MAX_REWIND_SNAPSHOT_BYTES {
            return;
        }
        while self.bytes_used + state.len() > max_bytes || self.snapshots.len() >= max_snapshots {
            let Some(oldest) = self.snapshots.pop_front() else {
                break;
            };
            self.bytes_used = self.bytes_used.saturating_sub(oldest.state.len());
        }
        self.bytes_used += state.len();
        self.snapshots.push_back(RewindSnapshot {
            frame_sequence,
            state,
        });
    }

    fn take_previous(&mut self, current_frame: u64) -> Option<RewindSnapshot> {
        while self
            .snapshots
            .back()
            .is_some_and(|snapshot| snapshot.frame_sequence >= current_frame)
        {
            if let Some(future) = self.snapshots.pop_back() {
                self.bytes_used = self.bytes_used.saturating_sub(future.state.len());
            }
        }
        let previous = self.snapshots.pop_back()?;
        self.bytes_used = self.bytes_used.saturating_sub(previous.state.len());
        Some(previous)
    }
}

#[derive(Default)]
struct RewindController {
    policy: RewindPolicy,
    buffer: RewindBuffer,
}

#[derive(Clone)]
pub struct EmulatorRuntime {
    sender: mpsc::SyncSender<Command>,
    status: Arc<Mutex<EmulatorStatus>>,
    latest_frame: Arc<Mutex<Option<FrameSnapshot>>>,
    audio_counters: Arc<AudioCounters>,
    audio_output_status: AudioOutputStatus,
    modified_session: Arc<AtomicBool>,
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
    FrameAdvance(mpsc::SyncSender<Result<(), EmulatorError>>),
    SetKeys(u32, mpsc::SyncSender<Result<(), EmulatorError>>),
    SetCheats(
        Vec<EmulatorCheat>,
        mpsc::SyncSender<Result<(), EmulatorError>>,
    ),
    SaveState(mpsc::SyncSender<Result<Vec<u8>, EmulatorError>>),
    LoadState(Vec<u8>, mpsc::SyncSender<Result<(), EmulatorError>>),
    SaveSram(mpsc::SyncSender<Result<Vec<u8>, EmulatorError>>),
    LoadSram(Vec<u8>, mpsc::SyncSender<Result<(), EmulatorError>>),
    SetSpeed(SpeedMode, mpsc::SyncSender<Result<(), EmulatorError>>),
    SetRewindPolicy(RewindPolicy, mpsc::SyncSender<Result<(), EmulatorError>>),
    Rewind(mpsc::SyncSender<Result<(), EmulatorError>>),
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
        let modified_session = Arc::new(AtomicBool::new(false));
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
            modified_session,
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

    pub fn modified_session(&self) -> bool {
        self.modified_session.load(Ordering::Relaxed)
    }

    pub fn load_rom(
        &self,
        platform: Platform,
        bytes: Vec<u8>,
        identity: RomIdentity,
    ) -> Result<(), EmulatorError> {
        let result = self.request(|reply| Command::Load {
            platform,
            bytes,
            identity,
            reply,
        });
        if result.is_ok() {
            self.modified_session.store(false, Ordering::Relaxed);
        }
        result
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
    pub fn frame_advance(&self) -> Result<(), EmulatorError> {
        self.request(Command::FrameAdvance)
    }
    pub fn set_speed(&self, speed: SpeedMode) -> Result<(), EmulatorError> {
        self.request(|reply| Command::SetSpeed(speed, reply))
    }
    pub fn set_rewind_policy(&self, policy: RewindPolicy) -> Result<(), EmulatorError> {
        self.request(|reply| Command::SetRewindPolicy(policy, reply))
    }
    pub fn rewind(&self) -> Result<(), EmulatorError> {
        self.request(Command::Rewind)
    }
    pub fn set_keys(&self, keys: u32) -> Result<(), EmulatorError> {
        self.request(|reply| Command::SetKeys(keys, reply))
    }

    pub fn set_cheats(&self, cheats: Vec<EmulatorCheat>) -> Result<(), EmulatorError> {
        let modified = cheats.iter().any(|cheat| cheat.enabled);
        self.request(|reply| Command::SetCheats(cheats, reply))?;
        self.modified_session.store(modified, Ordering::Relaxed);
        Ok(())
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
    let mut schedule = FrameSchedule {
        period: DEFAULT_FRAME_PERIOD,
        base_period: DEFAULT_FRAME_PERIOD,
        speed_mode: SpeedMode::Normal,
        next_frame: Instant::now() + DEFAULT_FRAME_PERIOD,
    };
    let mut rewind = RewindController::default();
    loop {
        let current_state = status
            .lock()
            .map(|value| value.state)
            .unwrap_or(SessionState::Error);
        let timeout = if current_state == SessionState::Running {
            schedule
                .next_frame
                .saturating_duration_since(Instant::now())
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
                &mut schedule,
                &mut rewind,
            ),
            Err(mpsc::RecvTimeoutError::Timeout) => {
                if let Some(active_core) = core.as_mut() {
                    match active_core.run_frame() {
                        Ok(frame) => {
                            let frame_sequence = frame.sequence;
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
                            if rewind.policy.enabled
                                && frame_sequence % u64::from(rewind.policy.interval_frames) == 0
                                && let Ok(snapshot) = active_core.save_state()
                            {
                                let max_bytes = usize::from(rewind.policy.memory_limit_mib)
                                    .saturating_mul(1024 * 1024);
                                let frame_rate = (1.0 / schedule.base_period.as_secs_f64()).ceil();
                                let max_snapshots =
                                    (f64::from(rewind.policy.history_seconds) * frame_rate
                                        / f64::from(rewind.policy.interval_frames))
                                    .ceil()
                                    .max(1.0) as usize;
                                rewind.buffer.capture(
                                    frame_sequence,
                                    snapshot,
                                    max_snapshots,
                                    max_bytes,
                                );
                            }
                        }
                        Err(error) => set_error(&status, error),
                    }
                }
                schedule.next_frame += schedule.period;
                let now = Instant::now();
                if schedule.next_frame < now {
                    schedule.next_frame = now + schedule.period;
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
    schedule: &mut FrameSchedule,
    rewind: &mut RewindController,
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
                schedule.base_period = new_core.frame_period()?;
                schedule.period = frame_period_for_speed(schedule.base_period, schedule.speed_mode);
                *core = Some(new_core);
                Ok(())
            });
            match result {
                Ok(()) => {
                    rewind.buffer.clear();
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
                    schedule.next_frame = Instant::now() + schedule.period;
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
                schedule.next_frame = Instant::now() + schedule.period;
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
                rewind.buffer.clear();
                if let Some(audio) = audio_engine.as_ref() {
                    audio.flush();
                }
                if let Ok(mut value) = status.lock() {
                    value.frame_sequence = 0;
                }
                if let Ok(mut frame) = latest_frame.lock() {
                    *frame = None;
                }
                schedule.next_frame = Instant::now() + schedule.period;
            }
            let _ = reply.try_send(result);
        }
        Command::FrameAdvance(reply) => {
            let state = status
                .lock()
                .map(|value| value.state)
                .unwrap_or(SessionState::Error);
            let result = if state != SessionState::Paused {
                Err(EmulatorError::InvalidState(
                    "avance de quadro exige emulação pausada".into(),
                ))
            } else if let Some(active_core) = core.as_mut() {
                active_core.run_frame().map(|frame| {
                    let _ = active_core.read_audio();
                    if let Ok(mut value) = status.lock() {
                        value.frame_sequence = frame.sequence;
                    }
                    if let Ok(mut latest) = latest_frame.lock() {
                        *latest = Some(frame);
                    }
                })
            } else {
                Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()))
            };
            if result.is_ok() {
                if let Some(audio) = audio_engine.as_ref() {
                    audio.flush();
                }
                schedule.next_frame = Instant::now() + schedule.period;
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
        Command::SetCheats(cheats, reply) => {
            let result = core.as_mut().map_or_else(
                || Err(EmulatorError::InvalidState("nenhuma ROM carregada".into())),
                |active_core| active_core.replace_cheats(&cheats),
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
            let mut restored_frame = None;
            let result = core
                .as_mut()
                .ok_or_else(|| EmulatorError::InvalidState("nenhuma ROM carregada".into()))
                .and_then(|active_core| {
                    active_core.load_state(&bytes)?;
                    let frame = active_core.run_frame()?;
                    let _ = active_core.read_audio();
                    restored_frame = Some(frame);
                    Ok(())
                });
            if result.is_ok()
                && let Some(frame) = restored_frame
            {
                if let Ok(mut value) = status.lock() {
                    value.frame_sequence = frame.sequence;
                }
                if let Ok(mut latest) = latest_frame.lock() {
                    *latest = Some(frame);
                }
            }
            if result.is_ok()
                && let Some(audio) = audio_engine.as_ref()
            {
                audio.flush();
            }
            if result.is_ok() {
                rewind.buffer.clear();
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
        Command::SetSpeed(speed, reply) => {
            schedule.speed_mode = speed;
            schedule.period = frame_period_for_speed(schedule.base_period, speed);
            schedule.next_frame = Instant::now() + schedule.period;
            if let Some(audio) = audio_engine.as_ref() {
                audio.set_speed_muted(speed != SpeedMode::Normal);
                audio.flush();
            }
            let _ = reply.try_send(Ok(()));
        }
        Command::SetRewindPolicy(policy, reply) => {
            let result = validate_rewind_policy(policy);
            if result.is_ok() {
                rewind.policy = policy;
                rewind.buffer.clear();
            }
            let _ = reply.try_send(result);
        }
        Command::Rewind(reply) => {
            let current_frame = status
                .lock()
                .map(|value| value.frame_sequence)
                .unwrap_or_default();
            let mut restored_frame = None;
            let result = if !rewind.policy.enabled {
                Err(EmulatorError::InvalidState("rewind está desativado".into()))
            } else {
                let previous = rewind.buffer.take_previous(current_frame);
                core.as_mut().map_or_else(
                    || Err(EmulatorError::InvalidState("nenhuma ROM carregada".into())),
                    |active_core| {
                        previous.map_or_else(
                            || {
                                Err(EmulatorError::InvalidState(
                                    "histórico de rewind vazio".into(),
                                ))
                            },
                            |snapshot| {
                                let display_sequence = snapshot.frame_sequence.saturating_add(1);
                                active_core
                                    .load_state(&snapshot.state)
                                    .and_then(|()| active_core.run_frame())
                                    .map(|mut frame| {
                                        let _ = active_core.read_audio();
                                        frame.sequence = display_sequence;
                                        restored_frame = Some(display_sequence);
                                        if let Ok(mut latest) = latest_frame.lock() {
                                            *latest = Some(frame);
                                        }
                                    })
                            },
                        )
                    },
                )
            };
            if result.is_ok() {
                if let Ok(mut value) = status.lock() {
                    value.state = SessionState::Paused;
                    if let Some(frame_sequence) = restored_frame {
                        value.frame_sequence = frame_sequence;
                    }
                }
                if let Some(audio) = audio_engine.as_ref() {
                    audio.flush();
                    audio.set_active(false);
                }
                if let Ok(mut frame) = latest_frame.lock() {
                    *frame = None;
                }
            }
            let _ = reply.try_send(result);
        }
        Command::Stop => {}
    }
}

fn validate_rewind_policy(policy: RewindPolicy) -> Result<(), EmulatorError> {
    if !(30..=600).contains(&policy.interval_frames)
        || !(5..=300).contains(&policy.history_seconds)
        || !(8..=256).contains(&policy.memory_limit_mib)
    {
        return Err(EmulatorError::InvalidState(
            "política de rewind fora dos limites permitidos".into(),
        ));
    }
    Ok(())
}

fn frame_period_for_speed(base: Duration, speed: SpeedMode) -> Duration {
    Duration::from_secs_f64(base.as_secs_f64() / f64::from(speed.factor()))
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
    use emulator_contracts::EmulatorCheatOrigin;

    #[test]
    fn speed_modes_adjust_frame_period_without_changing_the_base_clock() {
        let base = Duration::from_millis(16);
        assert_eq!(
            frame_period_for_speed(base, SpeedMode::Half),
            Duration::from_millis(32)
        );
        assert_eq!(frame_period_for_speed(base, SpeedMode::Normal), base);
        assert_eq!(
            frame_period_for_speed(base, SpeedMode::Double),
            Duration::from_millis(8)
        );
        assert_eq!(
            frame_period_for_speed(base, SpeedMode::Quadruple),
            Duration::from_millis(4)
        );
    }

    #[test]
    fn rewind_buffer_is_memory_bounded_and_discards_the_future_when_branching() {
        let mut buffer = RewindBuffer::default();
        buffer.capture(30, vec![1; 4], 3, 12);
        buffer.capture(60, vec![2; 4], 3, 12);
        buffer.capture(90, vec![3; 4], 3, 12);
        buffer.capture(120, vec![4; 4], 3, 12);
        assert_eq!(buffer.bytes_used, 12);
        assert_eq!(buffer.snapshots.len(), 3);

        let restored = buffer
            .take_previous(150)
            .expect("snapshot before current frame");
        assert_eq!(restored.frame_sequence, 120);
        assert_eq!(restored.state, vec![4; 4]);
        assert_eq!(buffer.bytes_used, 8);

        let restored = buffer.take_previous(120).expect("older branch snapshot");
        assert_eq!(restored.frame_sequence, 90);
        assert_eq!(
            buffer
                .snapshots
                .back()
                .map(|snapshot| snapshot.frame_sequence),
            Some(60)
        );
    }

    #[test]
    fn rewind_policy_rejects_unbounded_or_unusable_limits() {
        assert!(validate_rewind_policy(RewindPolicy::default()).is_ok());
        assert!(
            validate_rewind_policy(RewindPolicy {
                interval_frames: 0,
                ..RewindPolicy::default()
            })
            .is_err()
        );
        assert!(
            validate_rewind_policy(RewindPolicy {
                memory_limit_mib: u16::MAX,
                ..RewindPolicy::default()
            })
            .is_err()
        );
    }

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

    #[test]
    fn runtime_produces_non_silent_audio_from_homebrew_fixture() {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../tests/fixtures/generated/kotobaboy-homebrew-audio.gb");
        let rom = std::fs::read(path).expect("generated audio homebrew fixture");
        let runtime = EmulatorRuntime::start();
        runtime
            .load_rom(
                Platform::Gb,
                rom.clone(),
                RomIdentity {
                    sha256: "2f01bd008d10af3c6336fe0d5861d85afb3606456a79beb68d5b8a2bbcee3d5e"
                        .into(),
                    platform: Platform::Gb,
                    size_bytes: rom.len() as u64,
                },
            )
            .expect("load generated audio fixture");

        let deadline = Instant::now() + Duration::from_secs(3);
        while Instant::now() < deadline {
            if runtime.audio_diagnostics().non_silent_samples > 0 {
                return;
            }
            thread::sleep(Duration::from_millis(20));
        }

        let diagnostics = runtime.audio_diagnostics();
        assert!(diagnostics.produced_frames > 0, "{diagnostics:?}");
        assert!(diagnostics.non_silent_samples > 0, "{diagnostics:?}");
    }

    #[test]
    fn runtime_marks_sessions_modified_only_after_native_cheat_apply_succeeds() {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../tests/fixtures/generated/kotobaboy-homebrew.gb");
        let rom = std::fs::read(path).expect("generated homebrew fixture");
        let runtime = EmulatorRuntime::start();
        let identity = RomIdentity {
            sha256: "32711fc263bba369630e4af4dc788260b2b1ee60b80075500053a329beb8c04a".into(),
            platform: Platform::Gb,
            size_bytes: rom.len() as u64,
        };
        runtime
            .load_rom(Platform::Gb, rom.clone(), identity.clone())
            .expect("load GB homebrew");
        assert!(!runtime.modified_session());

        let enabled = EmulatorCheat {
            id: "ram-test".into(),
            name: "RAM test".into(),
            code: "C000:42".into(),
            format: emulator_contracts::EmulatorCheatFormat::GameBoyVba,
            origin: EmulatorCheatOrigin::Manual,
            enabled: true,
        };
        runtime
            .set_cheats(vec![enabled.clone()])
            .expect("apply native GB cheat");
        assert!(runtime.modified_session());

        let mut invalid = enabled.clone();
        invalid.code = "not valid".into();
        assert!(runtime.set_cheats(vec![invalid]).is_err());
        assert!(runtime.modified_session());

        let mut disabled = enabled;
        disabled.enabled = false;
        runtime
            .set_cheats(vec![disabled])
            .expect("disable native GB cheat");
        assert!(!runtime.modified_session());
        runtime
            .load_rom(Platform::Gb, rom, identity)
            .expect("reload homebrew");
        assert!(!runtime.modified_session());
    }

    #[test]
    fn frame_advance_requires_pause_and_advances_exactly_one_frame() {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../tests/fixtures/generated/kotobaboy-homebrew.gb");
        let rom = std::fs::read(path).expect("generated homebrew fixture");
        let runtime = EmulatorRuntime::start();
        runtime
            .load_rom(
                Platform::Gb,
                rom.clone(),
                RomIdentity {
                    sha256: "32711fc263bba369630e4af4dc788260b2b1ee60b80075500053a329beb8c04a"
                        .into(),
                    platform: Platform::Gb,
                    size_bytes: rom.len() as u64,
                },
            )
            .expect("load homebrew fixture");
        assert!(matches!(
            runtime.frame_advance(),
            Err(EmulatorError::InvalidState(_))
        ));
        runtime.pause().expect("pause before frame advance");
        let before = runtime.status().frame_sequence;

        runtime.frame_advance().expect("advance one frame");

        assert_eq!(runtime.status().frame_sequence, before + 1);
        assert_eq!(runtime.status().state, SessionState::Paused);
        assert!(runtime.take_latest_frame().is_some());
    }

    #[test]
    fn rewind_restores_an_older_snapshot_and_branches_while_paused() {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../tests/fixtures/generated/kotobaboy-homebrew.gb");
        let rom = std::fs::read(path).expect("generated homebrew fixture");
        let runtime = EmulatorRuntime::start();
        runtime
            .load_rom(
                Platform::Gb,
                rom.clone(),
                RomIdentity {
                    sha256: "32711fc263bba369630e4af4dc788260b2b1ee60b80075500053a329beb8c04a"
                        .into(),
                    platform: Platform::Gb,
                    size_bytes: rom.len() as u64,
                },
            )
            .expect("load homebrew fixture");
        runtime
            .set_rewind_policy(RewindPolicy {
                enabled: true,
                interval_frames: 30,
                history_seconds: 5,
                memory_limit_mib: 8,
            })
            .expect("enable bounded rewind");

        let deadline = Instant::now() + Duration::from_secs(3);
        while runtime.status().frame_sequence < 65 && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(20));
        }
        runtime.pause().expect("pause before restoring history");
        let current = runtime.status().frame_sequence;
        assert!(current >= 60, "current frame {current}");

        runtime.rewind().expect("restore previous snapshot");
        let first_restore = runtime.status().frame_sequence;
        assert!(
            first_restore < current,
            "{first_restore} should precede {current}"
        );
        assert_eq!(runtime.status().state, SessionState::Paused);

        runtime.rewind().expect("rewind again on the new branch");
        assert!(runtime.status().frame_sequence < first_restore);
        assert_eq!(runtime.status().state, SessionState::Paused);
    }
}
