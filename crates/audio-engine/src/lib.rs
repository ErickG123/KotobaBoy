use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, AtomicU32, AtomicU64, AtomicUsize, Ordering},
};
use std::time::Duration;

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, Sample, SampleFormat, SizedSample};
use ringbuf::{
    HeapCons, HeapProd, HeapRb,
    traits::{Consumer, Producer, Split},
};

const BUFFER_CAPACITY_FRAMES: usize = 16_384;
const TARGET_BUFFER_OCCUPANCY_FRAMES: usize = 4_096;
const RESAMPLER_RATE_CORRECTION_GAIN: f32 = 0.12;
const MAX_RESAMPLER_RATE_CORRECTION: f32 = 0.08;
const RESAMPLER_RATE_SMOOTHING: f32 = 0.05;
const SOURCE_CHANNELS: usize = 2;
const GAIN_RAMP_SECONDS: f32 = 0.015;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct StereoFrame {
    left: f32,
    right: f32,
}

#[derive(Default)]
struct SharedState {
    status: Mutex<OutputState>,
    active: AtomicBool,
    muted: AtomicBool,
    speed_muted: AtomicBool,
    volume_bits: AtomicU32,
    flush_generation: AtomicU64,
    callback_frames: AtomicU64,
    underrun_frames: AtomicU64,
    dropped_frames: AtomicU64,
    queued_frames: AtomicUsize,
}

#[derive(Default)]
struct OutputState {
    device_name: Option<String>,
    sample_rate_hz: Option<u32>,
    channels: Option<u16>,
    active: bool,
    error: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct AudioOutputDiagnostics {
    pub device_name: Option<String>,
    pub sample_rate_hz: Option<u32>,
    pub channels: Option<u16>,
    pub stream_active: bool,
    pub callback_frames: u64,
    pub underrun_frames: u64,
    pub dropped_frames: u64,
    pub buffer_capacity_frames: usize,
    pub buffer_occupancy_frames: usize,
    pub error: Option<String>,
}

#[derive(Clone, Default)]
pub struct AudioOutputStatus(Arc<SharedState>);

impl AudioOutputStatus {
    pub fn diagnostics(&self) -> AudioOutputDiagnostics {
        let state = self.0.status.lock().map(|state| {
            (
                state.device_name.clone(),
                state.sample_rate_hz,
                state.channels,
                state.active,
                state.error.clone(),
            )
        });
        let (device_name, sample_rate_hz, channels, stream_active, error) =
            state.unwrap_or_default();
        AudioOutputDiagnostics {
            device_name,
            sample_rate_hz,
            channels,
            stream_active,
            callback_frames: self.0.callback_frames.load(Ordering::Relaxed),
            underrun_frames: self.0.underrun_frames.load(Ordering::Relaxed),
            dropped_frames: self.0.dropped_frames.load(Ordering::Relaxed),
            buffer_capacity_frames: BUFFER_CAPACITY_FRAMES,
            buffer_occupancy_frames: self.0.queued_frames.load(Ordering::Relaxed),
            error,
        }
    }

    fn set_state(&self, update: impl FnOnce(&mut OutputState)) {
        if let Ok(mut state) = self.0.status.lock() {
            update(&mut state);
        }
    }

    pub fn set_volume(&self, volume: f32) {
        let value = if volume.is_finite() {
            volume.clamp(0.0, 1.0)
        } else {
            0.0
        };
        self.0.volume_bits.store(value.to_bits(), Ordering::Relaxed);
    }

    pub fn set_muted(&self, muted: bool) {
        self.0.muted.store(muted, Ordering::Relaxed);
    }

    pub fn set_speed_muted(&self, muted: bool) {
        self.0.speed_muted.store(muted, Ordering::Relaxed);
    }
}

pub struct AudioEngine {
    _stream: cpal::Stream,
    producer: HeapProd<StereoFrame>,
    status: AudioOutputStatus,
    source_rate_hz: u32,
}

impl AudioEngine {
    pub fn open(source_rate_hz: u32, status: AudioOutputStatus) -> Result<Self, String> {
        let result = Self::open_inner(source_rate_hz, status.clone());
        if let Err(error) = &result {
            status.set_state(|state| {
                state.active = false;
                state.error = Some(error.clone());
            });
        }
        result
    }

    fn open_inner(source_rate_hz: u32, status: AudioOutputStatus) -> Result<Self, String> {
        let host = cpal::default_host();
        let device = host.default_output_device().ok_or_else(|| {
            "Nenhum dispositivo de saída de áudio padrão foi encontrado".to_owned()
        })?;
        let device_name = device.to_string();
        let supported = device
            .default_output_config()
            .map_err(|error| error.to_string())?;
        let config = supported.config();
        let output_rate_hz = config.sample_rate;
        let output_channels = config.channels;
        let sample_format = supported.sample_format();
        let ring = HeapRb::<StereoFrame>::new(BUFFER_CAPACITY_FRAMES);
        let (producer, consumer) = ring.split();
        status
            .0
            .volume_bits
            .store(0.8_f32.to_bits(), Ordering::Relaxed);
        let stream = match sample_format {
            SampleFormat::F32 => build_stream::<f32>(
                &device,
                config,
                consumer,
                source_rate_hz,
                output_rate_hz,
                status.clone(),
            ),
            SampleFormat::F64 => build_stream::<f64>(
                &device,
                config,
                consumer,
                source_rate_hz,
                output_rate_hz,
                status.clone(),
            ),
            SampleFormat::I16 => build_stream::<i16>(
                &device,
                config,
                consumer,
                source_rate_hz,
                output_rate_hz,
                status.clone(),
            ),
            SampleFormat::I32 => build_stream::<i32>(
                &device,
                config,
                consumer,
                source_rate_hz,
                output_rate_hz,
                status.clone(),
            ),
            SampleFormat::U16 => build_stream::<u16>(
                &device,
                config,
                consumer,
                source_rate_hz,
                output_rate_hz,
                status.clone(),
            ),
            format => {
                return Err(format!(
                    "Formato de saída de áudio não suportado: {format:?}"
                ));
            }
        }
        .map_err(|error| error.to_string())?;
        stream.play().map_err(|error| error.to_string())?;
        status.set_state(|state| {
            state.device_name = Some(device_name);
            state.sample_rate_hz = Some(output_rate_hz);
            state.channels = Some(output_channels);
            state.active = true;
            state.error = None;
        });

        Ok(Self {
            _stream: stream,
            producer,
            status,
            source_rate_hz,
        })
    }

    pub fn push_i16(&mut self, samples: &[i16]) {
        let (stereo_frames, _) = samples.as_chunks::<SOURCE_CHANNELS>();
        for stereo in stereo_frames {
            let frame = StereoFrame {
                left: f32::from(stereo[0]) / 32768.0,
                right: f32::from(stereo[1]) / 32768.0,
            };
            self.status.0.queued_frames.fetch_add(1, Ordering::Relaxed);
            if self.producer.try_push(frame).is_err() {
                self.status.0.queued_frames.fetch_sub(1, Ordering::Relaxed);
                self.status.0.dropped_frames.fetch_add(1, Ordering::Relaxed);
                self.status
                    .0
                    .flush_generation
                    .fetch_add(1, Ordering::AcqRel);
            }
        }
    }

    pub fn set_volume(&self, volume: f32) {
        self.status.set_volume(volume);
    }

    pub fn set_muted(&self, muted: bool) {
        self.status.set_muted(muted);
    }

    pub fn set_speed_muted(&self, muted: bool) {
        self.status.set_speed_muted(muted);
    }

    pub fn set_active(&self, active: bool) {
        self.status.0.active.store(active, Ordering::Release);
        if !active {
            self.flush();
        }
    }

    pub fn flush(&self) {
        self.status
            .0
            .flush_generation
            .fetch_add(1, Ordering::AcqRel);
    }

    pub fn source_rate_hz(&self) -> u32 {
        self.source_rate_hz
    }
}

fn build_stream<T>(
    device: &cpal::Device,
    config: cpal::StreamConfig,
    consumer: HeapCons<StereoFrame>,
    source_rate_hz: u32,
    output_rate_hz: u32,
    status: AudioOutputStatus,
) -> Result<cpal::Stream, cpal::Error>
where
    T: SizedSample + FromSample<f32>,
{
    let channels = usize::from(config.channels);
    let callback_state = status.0.clone();
    let error_state = status.0.clone();
    let mut consumer = consumer;
    let mut resampler = Resampler::new(source_rate_hz, output_rate_hz, 0);
    device.build_output_stream(
        config,
        move |output: &mut [T], _| {
            render(
                output,
                channels,
                &mut consumer,
                &mut resampler,
                &callback_state,
            );
        },
        move |error| {
            if let Ok(mut state) = error_state.status.lock() {
                state.active = false;
                state.error = Some(error.to_string());
            }
        },
        Some(Duration::from_secs(2)),
    )
}

fn render<T>(
    output: &mut [T],
    channels: usize,
    consumer: &mut HeapCons<StereoFrame>,
    resampler: &mut Resampler,
    state: &SharedState,
) where
    T: Sample + FromSample<f32>,
{
    let epoch = state.flush_generation.load(Ordering::Acquire);
    let active = state.active.load(Ordering::Acquire);
    if epoch != resampler.generation {
        resampler.reset(epoch);
        while pop_frame(consumer, state).is_some() {}
    }
    let sample_frames = output.len() / channels.max(1);
    if !active {
        output.fill(T::from_sample(0.0));
        while pop_frame(consumer, state).is_some() {}
        state
            .callback_frames
            .fetch_add(sample_frames as u64, Ordering::Relaxed);
        return;
    }

    resampler.adjust_rate_for_occupancy(state.queued_frames.load(Ordering::Relaxed));

    let target_gain =
        if state.muted.load(Ordering::Relaxed) || state.speed_muted.load(Ordering::Relaxed) {
            0.0
        } else {
            f32::from_bits(state.volume_bits.load(Ordering::Relaxed)).clamp(0.0, 1.0)
        };
    let mut current_gain = target_gain;
    let output_rate_hz = resampler.output_rate_hz;
    for output_frame in output.chunks_mut(channels.max(1)) {
        let Some(frame) = resampler.next(consumer, state, epoch) else {
            output_frame.fill(T::from_sample(0.0));
            continue;
        };
        current_gain +=
            (target_gain - current_gain) / (output_rate_hz as f32 * GAIN_RAMP_SECONDS).max(1.0);
        let left = frame.left * current_gain;
        let right = frame.right * current_gain;
        match output_frame {
            [mono] => *mono = T::from_sample((left + right) * 0.5),
            [left_out, right_out, extra @ ..] => {
                *left_out = T::from_sample(left);
                *right_out = T::from_sample(right);
                extra.fill(T::from_sample(0.0));
            }
            [] => {}
        }
    }
    state
        .callback_frames
        .fetch_add(sample_frames as u64, Ordering::Relaxed);
}

struct Resampler {
    output_rate_hz: u32,
    nominal_ratio: f32,
    ratio: f32,
    phase: f32,
    current: Option<StereoFrame>,
    next: Option<StereoFrame>,
    generation: u64,
}

impl Resampler {
    fn new(source_rate_hz: u32, output_rate_hz: u32, generation: u64) -> Self {
        let ratio = source_rate_hz as f32 / output_rate_hz.max(1) as f32;
        Self {
            output_rate_hz: output_rate_hz.max(1),
            nominal_ratio: ratio,
            ratio,
            phase: 0.0,
            current: None,
            next: None,
            generation,
        }
    }

    fn adjust_rate_for_occupancy(&mut self, occupancy_frames: usize) {
        let occupancy_error = occupancy_frames as f32 - TARGET_BUFFER_OCCUPANCY_FRAMES as f32;
        let correction = (occupancy_error / TARGET_BUFFER_OCCUPANCY_FRAMES as f32
            * RESAMPLER_RATE_CORRECTION_GAIN)
            .clamp(
                -MAX_RESAMPLER_RATE_CORRECTION,
                MAX_RESAMPLER_RATE_CORRECTION,
            );
        let target_ratio = self.nominal_ratio * (1.0 + correction);
        self.ratio += (target_ratio - self.ratio) * RESAMPLER_RATE_SMOOTHING;
    }

    fn next(
        &mut self,
        consumer: &mut HeapCons<StereoFrame>,
        state: &SharedState,
        generation: u64,
    ) -> Option<StereoFrame> {
        if generation != self.generation {
            self.reset(generation);
        }
        if self.current.is_none() {
            self.current = pop_frame(consumer, state);
            self.next = pop_frame(consumer, state);
        }
        let (Some(current), Some(next)) = (self.current, self.next) else {
            state.underrun_frames.fetch_add(1, Ordering::Relaxed);
            return None;
        };
        let frame = StereoFrame {
            left: current.left + (next.left - current.left) * self.phase,
            right: current.right + (next.right - current.right) * self.phase,
        };
        self.phase += self.ratio;
        while self.phase >= 1.0 {
            self.current = self.next;
            self.next = pop_frame(consumer, state);
            self.phase -= 1.0;
            if self.next.is_none() {
                self.current = None;
                state.underrun_frames.fetch_add(1, Ordering::Relaxed);
                return None;
            }
        }
        Some(frame)
    }

    fn reset(&mut self, generation: u64) {
        self.current = None;
        self.next = None;
        self.phase = 0.0;
        self.generation = generation;
    }
}

fn pop_frame(consumer: &mut HeapCons<StereoFrame>, state: &SharedState) -> Option<StereoFrame> {
    let frame = consumer.try_pop();
    if frame.is_some() {
        state.queued_frames.fetch_sub(1, Ordering::Relaxed);
    }
    frame
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ring_buffer_is_bounded_and_counts_overflow() {
        let ring = HeapRb::<StereoFrame>::new(2);
        let (mut producer, mut consumer) = ring.split();
        let status = AudioOutputStatus::default();
        for value in [0.25_f32, 0.5, 0.75] {
            let frame = StereoFrame {
                left: value,
                right: -value,
            };
            if producer.try_push(frame).is_err() {
                status.0.dropped_frames.fetch_add(1, Ordering::Relaxed);
            } else {
                status.0.queued_frames.fetch_add(1, Ordering::Relaxed);
            }
        }
        assert_eq!(status.diagnostics().buffer_occupancy_frames, 2);
        assert_eq!(status.diagnostics().dropped_frames, 1);
        assert_eq!(consumer.try_pop().map(|frame| frame.left), Some(0.25));
    }

    #[test]
    fn resampler_converts_96khz_to_48khz_without_losing_stereo_order() {
        let ring = HeapRb::<StereoFrame>::new(6);
        let (mut producer, mut consumer) = ring.split();
        for value in [0.0_f32, 0.5, 1.0, 0.5, 0.0, -0.5] {
            producer
                .try_push(StereoFrame {
                    left: value,
                    right: -value,
                })
                .expect("test ring has room");
        }
        let state = SharedState::default();
        state.active.store(true, Ordering::Relaxed);
        state.queued_frames.store(6, Ordering::Relaxed);
        let mut resampler = Resampler::new(96_000, 48_000, 0);
        let first = resampler
            .next(&mut consumer, &state, 0)
            .expect("first output frame");
        let second = resampler
            .next(&mut consumer, &state, 0)
            .expect("second output frame");
        assert_eq!(first.left, 0.0);
        assert_eq!(first.right, 0.0);
        assert_eq!(second.left, 1.0);
        assert_eq!(second.right, -1.0);
        assert_eq!(state.queued_frames.load(Ordering::Relaxed), 0);
    }

    #[test]
    fn output_pause_flushes_queued_audio_without_underrun() {
        let ring = HeapRb::<StereoFrame>::new(4);
        let (mut producer, mut consumer) = ring.split();
        producer
            .try_push(StereoFrame {
                left: 1.0,
                right: 1.0,
            })
            .expect("ring has room");
        let state = SharedState::default();
        state.queued_frames.store(1, Ordering::Relaxed);
        let mut output = [0.0_f32; 8];
        let mut resampler = Resampler::new(96_000, 48_000, 0);
        render(&mut output, 2, &mut consumer, &mut resampler, &state);
        assert!(output.iter().all(|sample| *sample == 0.0));
        assert_eq!(state.queued_frames.load(Ordering::Relaxed), 0);
        assert_eq!(state.underrun_frames.load(Ordering::Relaxed), 0);
    }

    #[test]
    fn resampler_compensates_boundedly_for_queue_drift() {
        let mut resampler = Resampler::new(96_000, 48_000, 0);
        let nominal = resampler.nominal_ratio;

        for _ in 0..100 {
            resampler.adjust_rate_for_occupancy(0);
        }
        assert!(resampler.ratio < nominal);
        assert!(resampler.ratio >= nominal * (1.0 - MAX_RESAMPLER_RATE_CORRECTION));

        for _ in 0..100 {
            resampler.adjust_rate_for_occupancy(BUFFER_CAPACITY_FRAMES);
        }
        assert!(resampler.ratio > nominal);
        assert!(resampler.ratio <= nominal * (1.0 + MAX_RESAMPLER_RATE_CORRECTION));
    }

    #[test]
    fn resampler_tracks_a_slightly_slower_pcm_producer_without_starving() {
        let mut resampler = Resampler::new(96_000, 48_000, 0);
        let mut occupancy = TARGET_BUFFER_OCCUPANCY_FRAMES as i64;

        for _ in 0..10_000 {
            resampler.adjust_rate_for_occupancy(occupancy as usize);
            let consumed_frames = (resampler.ratio * 480.0).round() as i64;
            occupancy += 940 - consumed_frames;
            assert!(
                occupancy > 0,
                "the bounded controller must avoid starvation"
            );
            assert!(occupancy <= BUFFER_CAPACITY_FRAMES as i64);
        }

        assert!((3_000..TARGET_BUFFER_OCCUPANCY_FRAMES as i64).contains(&occupancy));
        assert!(resampler.ratio < resampler.nominal_ratio);
    }

    #[test]
    fn non_normal_speed_mutes_output_without_changing_user_mute_preference() {
        let ring = HeapRb::<StereoFrame>::new(4);
        let (mut producer, mut consumer) = ring.split();
        producer
            .try_push(StereoFrame {
                left: 0.75,
                right: -0.75,
            })
            .expect("ring has room");
        producer
            .try_push(StereoFrame {
                left: 0.5,
                right: -0.5,
            })
            .expect("ring has room");
        producer
            .try_push(StereoFrame {
                left: 0.25,
                right: -0.25,
            })
            .expect("ring has room");
        let state = SharedState::default();
        state.active.store(true, Ordering::Relaxed);
        state.speed_muted.store(true, Ordering::Relaxed);
        state.queued_frames.store(3, Ordering::Relaxed);
        let mut output = [1.0_f32; 2];
        let mut resampler = Resampler::new(48_000, 48_000, 0);

        render(&mut output, 2, &mut consumer, &mut resampler, &state);

        assert_eq!(output, [0.0, 0.0]);
        assert!(!state.muted.load(Ordering::Relaxed));
    }
}
