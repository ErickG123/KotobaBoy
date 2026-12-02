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
                sha256: "fe5b430e78718c9fcb074a554b61fd47feb49eda37cdddce05ed0de9a36ec437".into(),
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
        "Live OCR/emulation diagnostics: OCR wall={}ms, frames={} in {:.2}s ({:.2} FPS), PCM produced={} frames, output callbacks={} frames, dropped={} frames, underruns={} frames, queue={}/{} frames, non-silent samples={}",
        inference_elapsed.as_millis(),
        frames_advanced,
        inference_elapsed.as_secs_f64(),
        frames_advanced as f64 / inference_elapsed.as_secs_f64(),
        audio.produced_frames,
        audio.callback_frames,
        audio.dropped_frames,
        audio.underrun_frames,
        audio.buffer_occupancy_frames,
        audio.buffer_capacity_frames,
        audio.non_silent_samples,
    );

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
    assert_eq!(warm_audio.dropped_frames, 0);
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
    drop(emulator);
    drop(runtime);
    let _ = fs::remove_dir_all(temp);
}
