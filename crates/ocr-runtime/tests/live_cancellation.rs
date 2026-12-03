use std::{
    fs,
    path::PathBuf,
    sync::Arc,
    thread,
    time::{Duration, Instant},
};

use emulator_contracts::{Platform, RomIdentity};
use emulator_runtime::EmulatorRuntime;
use kotobaboy_ocr_runtime::{OcrError, OcrRuntime};

const LONG_SESSION_TEST_VOLUME: f32 = 0.2;

#[test]
#[ignore = "requires the locally provisioned Manga OCR model and Python environment"]
fn cold_and_warm_ocr_run_during_emulation_and_cancel_active_inference() {
    let png_path = PathBuf::from(std::env::var_os("KOTOBA_OCR_TEST_IMAGE").expect("test PNG path"));
    let png = fs::read(png_path).expect("generated local OCR fixture");
    let temp = std::env::temp_dir().join(format!("kotobaboy-ocr-cancel-{}", std::process::id()));
    let runtime = Arc::new(OcrRuntime::from_environment(temp.clone()));
    assert!(
        runtime.is_configured(),
        "set KOTOBA_OCR_PYTHON, KOTOBA_OCR_WORKER and KOTOBA_MANGA_OCR_MODEL"
    );

    let rom_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../tests/fixtures/generated/kotobaboy-homebrew-audio.gb");
    let rom = fs::read(rom_path).expect("generated audio homebrew fixture");
    let emulator = EmulatorRuntime::start();
    emulator
        .load_rom(
            Platform::Gb,
            rom.clone(),
            RomIdentity {
                sha256: "2f01bd008d10af3c6336fe0d5861d85afb3606456a79beb68d5b8a2bbcee3d5e".into(),
                platform: Platform::Gb,
                size_bytes: rom.len() as u64,
            },
        )
        .expect("load generated audio fixture");
    let initial_sequence = emulator.status().frame_sequence;

    let inference_runtime = Arc::clone(&runtime);
    let inference_png = png.clone();
    let inference = thread::spawn(move || inference_runtime.recognize_png(&inference_png));
    let started = Instant::now();
    let mut next_input = Instant::now();
    let mut inference_timed_out = false;
    while !inference.is_finished() {
        if started.elapsed() >= Duration::from_secs(90) {
            inference_timed_out = true;
            runtime.cancel();
            break;
        }
        if next_input <= Instant::now() {
            emulator
                .set_keys(1)
                .expect("emulator input remains responsive");
            next_input = Instant::now() + Duration::from_millis(250);
        }
        thread::sleep(Duration::from_millis(40));
    }
    let first_result = inference.join().expect("real OCR inference thread");
    if inference_timed_out {
        assert!(matches!(
            first_result,
            Err(OcrError::Cancelled | OcrError::Timeout)
        ));
        panic!("real OCR exceeded its 90 second request timeout");
    }
    let first = first_result.expect("real local OCR inference");
    assert!(!first.model_revision.is_empty());
    assert!(
        first.elapsed_ms > 0,
        "worker timing must include a real inference request"
    );
    assert!(
        !first.text.trim().is_empty(),
        "the local OCR worker returned no text for the Japanese fixture"
    );
    let inference_elapsed = started.elapsed();
    let frames_advanced = emulator
        .status()
        .frame_sequence
        .saturating_sub(initial_sequence);
    assert!(
        frames_advanced > 10,
        "emulator frames must continue while OCR initializes and recognizes"
    );
    let audio = emulator.audio_diagnostics();
    assert!(audio.produced_frames > 0);
    assert!(audio.non_silent_samples > 0);
    if audio.stream_active {
        assert!(
            audio.callback_frames > 0,
            "native audio callback consumes buffers"
        );
    } else {
        eprintln!(
            "Native audio device unavailable during live OCR test: {:?}",
            audio.output_error
        );
    }
    assert_eq!(audio.buffer_capacity_frames, 16_384);
    assert!(audio.buffer_occupancy_frames <= audio.buffer_capacity_frames);
    eprintln!(
        "Live OCR/emulation diagnostics: OCR wall={}ms, frames={} in {:.2}s ({:.2} FPS), output active={}, output rate={:?}Hz/channels={:?}, PCM produced={} frames, output callbacks={} frames, dropped={} frames, underruns={} frames, queue={}/{} frames, non-silent samples={}",
        inference_elapsed.as_millis(),
        frames_advanced,
        inference_elapsed.as_secs_f64(),
        frames_advanced as f64 / inference_elapsed.as_secs_f64(),
        audio.stream_active,
        audio.output_sample_rate_hz,
        audio.output_channels,
        audio.produced_frames,
        audio.callback_frames,
        audio.dropped_frames,
        audio.underrun_frames,
        audio.buffer_occupancy_frames,
        audio.buffer_capacity_frames,
        audio.non_silent_samples,
    );

    let warm_start_audio = emulator.audio_diagnostics();
    let warm_started = Instant::now();
    let warm_start_sequence = emulator.status().frame_sequence;
    let warm_runtime = Arc::clone(&runtime);
    let warm_png = png.clone();
    let warm_inference = thread::spawn(move || warm_runtime.recognize_png(&warm_png));
    let mut next_warm_input = Instant::now();
    let mut warm_timed_out = false;
    while !warm_inference.is_finished() {
        if warm_started.elapsed() >= Duration::from_secs(90) {
            warm_timed_out = true;
            runtime.cancel();
            break;
        }
        if next_warm_input <= Instant::now() {
            emulator
                .set_keys(1)
                .expect("emulator input remains responsive during warm OCR");
            next_warm_input = Instant::now() + Duration::from_millis(250);
        }
        thread::sleep(Duration::from_millis(40));
    }
    let warm_result = warm_inference.join().expect("warm OCR inference thread");
    if warm_timed_out {
        assert!(matches!(
            warm_result,
            Err(OcrError::Cancelled | OcrError::Timeout)
        ));
        panic!("warm OCR exceeded its 90 second request timeout");
    }
    let warm = warm_result.expect("second OCR request reuses the persistent worker");
    let warm_elapsed = warm_started.elapsed();
    let warm_frames = emulator
        .status()
        .frame_sequence
        .saturating_sub(warm_start_sequence);
    assert!(!warm.text.trim().is_empty());
    assert_eq!(warm.model_revision, first.model_revision);
    assert!(warm_frames > 1, "frames continue during warm OCR");
    let warm_audio = emulator.audio_diagnostics();
    if warm_audio.stream_active {
        let warm_produced_frames = warm_audio
            .produced_frames
            .saturating_sub(warm_start_audio.produced_frames);
        let warm_dropped_frames = warm_audio
            .dropped_frames
            .saturating_sub(warm_start_audio.dropped_frames);
        let warm_callback_frames = warm_audio
            .callback_frames
            .saturating_sub(warm_start_audio.callback_frames);
        let warm_underrun_frames = warm_audio
            .underrun_frames
            .saturating_sub(warm_start_audio.underrun_frames);
        assert!(
            warm_callback_frames > 0,
            "audio output callback advanced during warm OCR"
        );
        assert!(
            (warm_dropped_frames as f64) < (warm_produced_frames as f64 * 0.05),
            "excessive audio overrun during warm OCR: dropped={warm_dropped_frames}, produced={warm_produced_frames}"
        );
        assert!(
            (warm_underrun_frames as f64) < (warm_callback_frames as f64 * 0.05),
            "excessive audio underrun during warm OCR: underruns={warm_underrun_frames}, callbacks={warm_callback_frames}"
        );
    }
    eprintln!(
        "Persistent OCR worker warm request: {}ms, {} frames advanced, {} PCM frames produced, {} output callbacks, {} dropped, queue={}/{} frames",
        warm_elapsed.as_millis(),
        warm_frames,
        warm_audio.produced_frames,
        warm_audio.callback_frames,
        warm_audio.dropped_frames,
        warm_audio.buffer_occupancy_frames,
        warm_audio.buffer_capacity_frames,
    );

    let in_flight_runtime = Arc::clone(&runtime);
    let request = thread::spawn(move || in_flight_runtime.recognize_png(&png));
    thread::sleep(Duration::from_millis(25));
    runtime.cancel();
    assert!(matches!(
        request.join().expect("OCR request thread"),
        Err(OcrError::Cancelled)
    ));

    emulator.set_audio_volume(LONG_SESSION_TEST_VOLUME);
    let long_session_started = Instant::now();
    let long_session_seconds = std::env::var("KOTOBA_LIVE_SESSION_SECONDS")
        .ok()
        .and_then(|value| value.parse::<u64>().ok())
        .filter(|seconds| *seconds > 0)
        .unwrap_or(15 * 60);
    let long_session_deadline = long_session_started + Duration::from_secs(long_session_seconds);
    let long_session_start_frame = emulator.status().frame_sequence;
    let mut next_long_session_input = Instant::now();
    let long_session_start_audio = emulator.audio_diagnostics();
    while Instant::now() < long_session_deadline {
        let session_status = emulator.status();
        assert_eq!(
            session_status.state,
            emulator_contracts::SessionState::Running
        );
        if next_long_session_input <= Instant::now() {
            emulator
                .set_keys(1)
                .expect("input remains responsive during prolonged session");
            next_long_session_input = Instant::now() + Duration::from_millis(250);
        }
        let audio = emulator.audio_diagnostics();
        assert!(audio.buffer_occupancy_frames <= audio.buffer_capacity_frames);
        thread::sleep(Duration::from_millis(250));
    }
    let long_session_elapsed = long_session_started.elapsed();
    let long_session_frames = emulator
        .status()
        .frame_sequence
        .saturating_sub(long_session_start_frame);
    let long_session_audio = emulator.audio_diagnostics();
    assert!(
        long_session_frames > long_session_seconds.saturating_mul(40),
        "{long_session_frames} frames over {long_session_seconds} seconds"
    );
    assert!(long_session_audio.produced_frames > 0);
    assert!(long_session_audio.non_silent_samples > 0);
    assert!(
        long_session_audio.buffer_occupancy_frames <= long_session_audio.buffer_capacity_frames
    );
    if long_session_audio.stream_active {
        let produced_frames = long_session_audio
            .produced_frames
            .saturating_sub(long_session_start_audio.produced_frames);
        let dropped_frames = long_session_audio
            .dropped_frames
            .saturating_sub(long_session_start_audio.dropped_frames);
        let callback_frames = long_session_audio
            .callback_frames
            .saturating_sub(long_session_start_audio.callback_frames);
        let underrun_frames = long_session_audio
            .underrun_frames
            .saturating_sub(long_session_start_audio.underrun_frames);
        assert!(callback_frames > 0);
        assert!(
            (dropped_frames as f64) < (produced_frames as f64 * 0.05),
            "excessive audio overrun: dropped={dropped_frames}, produced={produced_frames}"
        );
        assert!(
            (underrun_frames as f64) < (callback_frames as f64 * 0.05),
            "excessive audio underrun: underruns={underrun_frames}, callbacks={callback_frames}"
        );
    } else {
        eprintln!(
            "Native audio device unavailable during prolonged session: {:?}",
            long_session_audio.output_error
        );
    }
    eprintln!(
        "Prolonged live session: {:.1} minutes, {} frames, {} non-silent samples, {} output callbacks, {} drops, {} underruns, queue={}/{}",
        long_session_elapsed.as_secs_f64() / 60.0,
        long_session_frames,
        long_session_audio.non_silent_samples,
        long_session_audio
            .callback_frames
            .saturating_sub(long_session_start_audio.callback_frames),
        long_session_audio
            .dropped_frames
            .saturating_sub(long_session_start_audio.dropped_frames),
        long_session_audio
            .underrun_frames
            .saturating_sub(long_session_start_audio.underrun_frames),
        long_session_audio.buffer_occupancy_frames,
        long_session_audio.buffer_capacity_frames,
    );
    drop(emulator);
    drop(runtime);
    let _ = fs::remove_dir_all(temp);
}
