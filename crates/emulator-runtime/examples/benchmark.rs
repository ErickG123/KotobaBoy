use std::{
    env, fs,
    path::PathBuf,
    thread,
    time::{Duration, Instant},
};

use emulator_contracts::{Platform, RomIdentity, SessionState};
use emulator_runtime::EmulatorRuntime;

fn percentile(values: &[u128], percentile: usize) -> Option<u128> {
    if values.is_empty() {
        return None;
    }
    let mut ordered = values.to_vec();
    ordered.sort_unstable();
    Some(ordered[((ordered.len() - 1) * percentile).div_ceil(100)])
}

fn measure_fixture(path: PathBuf, platform: Platform, frames_target: u64) -> Result<(), String> {
    let bytes = fs::read(&path).map_err(|error| format!("{}: {error}", path.display()))?;
    let runtime = EmulatorRuntime::start();
    runtime
        .load_rom(
            platform,
            bytes.clone(),
            RomIdentity {
                sha256: "0".repeat(64),
                platform,
                size_bytes: bytes.len() as u64,
            },
        )
        .map_err(|error| format!("load {}: {error:?}", path.display()))?;

    let started = Instant::now();
    let timeout = Duration::from_secs(45);
    let mut last_sequence = 0_u64;
    let mut last_frame_at = None;
    let mut intervals_us = Vec::new();
    let mut input_latency_us = Vec::new();
    let mut audio_stereo_frames = 0_u64;
    let mut skipped_sequences = 0_u64;
    let mut state_save_us = Vec::new();
    let mut sram_save_us = Vec::new();
    let mut sram_bytes = 0_usize;

    while last_sequence < frames_target {
        if started.elapsed() > timeout {
            return Err(format!(
                "timeout: {} observed {} of {frames_target} frames; state={:?}",
                path.display(),
                last_sequence,
                runtime.status().state
            ));
        }

        if let Some(frame) = runtime.take_latest_frame()
            && frame.sequence > last_sequence
        {
            let observed_at = Instant::now();
            if let Some(previous) = last_frame_at.replace(observed_at) {
                intervals_us.push(observed_at.duration_since(previous).as_micros());
            }
            skipped_sequences += frame.sequence.saturating_sub(last_sequence + 1);
            last_sequence = frame.sequence;

            if last_sequence.is_multiple_of(12) {
                let keys = if last_sequence.is_multiple_of(24) {
                    1 << 4
                } else {
                    0
                };
                let input_started = Instant::now();
                runtime
                    .set_keys(keys)
                    .map_err(|error| format!("set_keys: {error:?}"))?;
                input_latency_us.push(input_started.elapsed().as_micros());
            }
        }

        audio_stereo_frames += (runtime.take_audio_samples().len() / 2) as u64;
        thread::sleep(Duration::from_millis(1));
    }

    runtime
        .pause()
        .map_err(|error| format!("pause: {error:?}"))?;
    for _ in 0..20 {
        let operation_started = Instant::now();
        runtime
            .save_state()
            .map_err(|error| format!("save_state: {error:?}"))?;
        state_save_us.push(operation_started.elapsed().as_micros());
    }
    if matches!(platform, Platform::Gb | Platform::Gbc) {
        for _ in 0..20 {
            let operation_started = Instant::now();
            sram_bytes = runtime
                .save_sram()
                .map_err(|error| format!("save_sram: {error:?}"))?
                .len();
            sram_save_us.push(operation_started.elapsed().as_micros());
        }
    }

    let elapsed = started.elapsed();
    let observed_fps = last_sequence as f64 / elapsed.as_secs_f64();
    let median_frame_interval = percentile(&intervals_us, 50).unwrap_or_default();
    let p95_frame_interval = percentile(&intervals_us, 95).unwrap_or_default();
    let input_p50 = percentile(&input_latency_us, 50).unwrap_or_default();
    let input_p95 = percentile(&input_latency_us, 95).unwrap_or_default();
    let state_p50 = percentile(&state_save_us, 50).unwrap_or_default();
    let state_p95 = percentile(&state_save_us, 95).unwrap_or_default();
    let sram_p50 = percentile(&sram_save_us, 50).unwrap_or_default();
    let sram_p95 = percentile(&sram_save_us, 95).unwrap_or_default();
    println!(
        "{},{},{:.2},{},{},{},{},{:.0},{},{},{},{},{},{}",
        path.file_name().unwrap_or_default().to_string_lossy(),
        last_sequence,
        observed_fps,
        median_frame_interval,
        p95_frame_interval,
        skipped_sequences,
        audio_stereo_frames,
        audio_stereo_frames as f64 / elapsed.as_secs_f64(),
        emulator_mgba::MgbaCore::audio_sample_rate_hz(),
        input_p50,
        input_p95,
        state_p50,
        state_p95,
        sram_bytes
    );
    if !sram_save_us.is_empty() {
        eprintln!(
            "{} SRAM save p50={}us p95={}us ({} bytes)",
            path.display(),
            sram_p50,
            sram_p95,
            sram_bytes
        );
    }
    if runtime.status().state != SessionState::Paused {
        return Err("runtime left the paused state unexpectedly".into());
    }
    eprintln!(
        "{} input command p50={}us p95={}us; save-state p50={}us p95={}us",
        path.display(),
        input_p50,
        input_p95,
        state_p50,
        state_p95
    );
    Ok(())
}

fn main() -> Result<(), String> {
    let frames_target = env::args()
        .nth(1)
        .map(|value| value.parse::<u64>().map_err(|error| error.to_string()))
        .transpose()?
        .unwrap_or(360);
    if frames_target < 60 {
        return Err("use at least 60 measured frames per fixture".into());
    }

    let fixtures = [
        ("kotobaboy-homebrew.gb", Platform::Gb),
        ("kotobaboy-homebrew.gbc", Platform::Gbc),
        ("kotobaboy-homebrew.gba", Platform::Gba),
        ("kotobaboy-homebrew-save.gb", Platform::Gb),
    ];
    println!(
        "fixture,frames,fps,frame_interval_p50_us,frame_interval_p95_us,skipped,audio_stereo_frames,measured_pcm_frames_per_second,source_sample_rate_hz,input_command_p50_us,input_command_p95_us,save_state_p50_us,save_state_p95_us,sram_bytes"
    );
    for (name, platform) in fixtures {
        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../tests/fixtures/generated")
            .join(name);
        measure_fixture(path, platform, frames_target)?;
    }
    Ok(())
}
