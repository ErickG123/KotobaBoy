use std::{
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::Duration,
};

use kotobaboy_translation_runtime::{translate_cancellable, translate_with_context};

#[test]
#[ignore = "requires a running local Ollama server and the model named by KOTOBA_TEST_OLLAMA_MODEL"]
fn translates_through_the_local_provider() {
    let model = std::env::var("KOTOBA_TEST_OLLAMA_MODEL").expect("local Ollama test model");
    let context = "さくらさんは町へ行きます。";
    let result = translate_with_context(
        "こんにちは",
        &model,
        context,
        &std::sync::atomic::AtomicBool::new(false),
    )
    .expect("Ollama translation response");
    assert!(!result.text.trim().is_empty());
    assert_eq!(result.provider, "Ollama local (127.0.0.1)");
    assert_eq!(result.model, model);
    assert_eq!(
        result.context,
        kotobaboy_translation_runtime::translation_context_key(context, &[])
            .expect("translation cache context key")
    );
    assert_eq!(
        result.provider_version,
        kotobaboy_translation_runtime::OLLAMA_PROVIDER_VERSION
    );
}

#[test]
#[ignore = "requires a running local Ollama server and the model named by KOTOBA_TEST_OLLAMA_MODEL"]
fn cancels_an_active_local_translation_stream() {
    let model = std::env::var("KOTOBA_TEST_OLLAMA_MODEL").expect("local Ollama test model");
    let cancelled = Arc::new(AtomicBool::new(false));
    let cancel_after_start = Arc::clone(&cancelled);
    let canceller = thread::spawn(move || {
        thread::sleep(Duration::from_secs(2));
        cancel_after_start.store(true, Ordering::Release);
    });
    let text = "猫が走ります。".repeat(1_000);
    let started = std::time::Instant::now();
    let result = translate_cancellable(&text, &model, &cancelled);
    let elapsed = started.elapsed();
    canceller.join().unwrap();
    assert_eq!(result.unwrap_err(), "Tradução cancelada.");
    assert!(
        elapsed < Duration::from_secs(5),
        "cancellation took {elapsed:?}"
    );
}
