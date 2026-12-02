use std::{fs, path::PathBuf, sync::Arc, thread, time::Duration};

use kotobaboy_ocr_runtime::{OcrError, OcrRuntime};

#[test]
#[ignore = "requires the locally provisioned Manga OCR model and Python environment"]
fn cancellation_kills_an_active_inference_worker() {
    let png_path = PathBuf::from(std::env::var_os("KOTOBA_OCR_TEST_IMAGE").expect("test PNG path"));
    let png = fs::read(png_path).expect("generated local OCR fixture");
    let temp = std::env::temp_dir().join(format!("kotobaboy-ocr-cancel-{}", std::process::id()));
    let runtime = Arc::new(OcrRuntime::from_environment(temp.clone()));
    assert!(
        runtime.is_configured(),
        "set KOTOBA_OCR_PYTHON, KOTOBA_OCR_WORKER and KOTOBA_MANGA_OCR_MODEL"
    );

    let first = runtime
        .recognize_png(&png)
        .expect("warm up actual local OCR inference");
    assert!(!first.model_revision.is_empty());
    assert!(
        first.elapsed_ms > 0,
        "worker timing must include a real inference request"
    );
    assert!(
        !first.text.trim().is_empty(),
        "the local OCR worker returned no text for the Japanese fixture"
    );

    let in_flight_runtime = Arc::clone(&runtime);
    let request = thread::spawn(move || in_flight_runtime.recognize_png(&png));
    thread::sleep(Duration::from_millis(25));
    runtime.cancel();
    assert!(matches!(
        request.join().expect("OCR request thread"),
        Err(OcrError::Cancelled)
    ));
    drop(runtime);
    let _ = fs::remove_dir_all(temp);
}
