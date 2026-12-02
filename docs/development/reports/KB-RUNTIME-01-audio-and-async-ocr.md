# KB-RUNTIME-01 — Audio playback and asynchronous OCR

**Date:** 2026-12-02
**Result:** PARTIAL

## Initial diagnosis

### Audio

The playback path is currently `mGBA APU → C ABI read_audio → Rust bounded PCM queue → Tauri binary command → Angular Web Audio`. No physical native Rust audio backend exists in this revision. The pinned mGBA source (`native/dependencies/mgba`, 0.10.5) creates a zero-initialized core options struct. The shim loaded its config without providing mGBA's frontends' nonzero volume default, so `mCoreLoadForeignConfig` left `volume` at zero and the GB/GBA core set master output volume to zero. This explains why the application could run the game while its audio samples were silent.

### OCR

`recognize_crop` was a synchronous Tauri command. It called `OcrRuntime::recognize_png`, which writes the crop and waits for the persistent Python worker response (up to 90 seconds) on the calling thread. Tauri synchronous commands run on its main thread, so cold worker/model startup and inference could freeze the UI. The mGBA core itself is on a dedicated runtime thread, and the OCR path did not hold its core lock; the freeze was a Tauri command scheduling problem, not inference inside the emulation loop.

The Python process was already persistent after first use, and the Manga OCR model was loaded once per worker. The runtime already limited inference to one in-flight operation, supported timeout/cancel, drained stdout/stderr independently, and killed/waited for the child on drop. Those mechanisms were retained.

## Changes

- The C shim now overrides mGBA's `volume` to `0x100` and `mute` to `false` before loading foreign config. Application volume and mute remain output controls, not APU-generation controls.
- Added a deterministic homebrew GB fixture that enables channel 1. The C smoke test reads PCM after frames and fails unless it contains nonzero samples. This protects the exact regression that previously silenced the core.
- `OcrRuntime` now has cloneable shared state. `recognize_crop` is asynchronous, copies the raw PNG request, and performs filesystem, process and inference work through Tauri's blocking task pool. It returns errors from both the worker and task join.
- The Angular capture records the source ROM hash and ignores OCR results from a session that is no longer active. Automatic resume after optional pause-on-capture is also limited to that same ROM session.
- Updated AGENTS runtime rules, architecture guidance, and the runtime summary in the architecture overview.

## Evidence

| Validation | Result |
|---|---|
| `./scripts/build-mgba.ps1 -Configuration Release` | PASS; CMake build and CTest 1/1 |
| Native audio fixture | PASS; three-frame homebrew run emitted nonzero PCM samples |
| `cargo test -p kotobaboy-ocr-runtime --locked` | PASS; 2 unit tests, 1 model-dependent live test ignored by default |
| `cargo check -p kotobaboy-desktop --locked` | PASS |
| `cargo test --workspace --locked` | PASS; 40 passed, 3 service/model-dependent tests ignored |
| `cargo clippy --workspace --all-targets --locked -- -D warnings` | PASS |
| `npm run check` | Partial run: doctor, architecture check (32 TS files), architecture tests 9/9, format and lint passed; Angular test initially hit sandbox `spawn EPERM` |
| `npm test -- --watch=false` outside sandbox | PASS; 19/19 |
| `npm run build` | PASS; Angular production bundle and Tauri Rust release executable built |
| `npm run dev` | PASS outside sandbox; Angular server started and Tauri debug executable launched. The app was closed after startup validation; no interactive ROM/audio/OCR acceptance was performed |
| Python OCR worker protocol tests | PASS; 3/3 when rerun outside sandbox after temporary-directory access was denied inside it |
| Ignored live OCR cancellation test | NOT RUN: this shell had no `KOTOBA_OCR_TEST_IMAGE`; the test failed at fixture lookup before starting OCR |
| Real-model OCR during active emulation | NOT MEASURED in this change; prior live model evidence remains in KB-06 |
| Audible output from a physical device | NOT MEASURED; requires desktop/hardware acceptance |
| FPS, OCR duration, CPU/memory and audio underruns before/after | NOT_MEASURED; no comparable capture was taken |

## Limits and pending work

- The user-facing path still carries PCM batches through Tauri IPC and Web Audio. A native CPAL output, continuous device stream, measured buffer occupancy/underruns, device status and latency have not been implemented or validated. Because source samples were muted, the regression is fixed at its demonstrated cause, but physical playback remains unconfirmed.
- The asynchronous OCR command keeps one in-flight inference and returns a response rather than exposing job IDs/status events. The Angular action stays locally busy until the response; it does not block navigation or the emulator. A bounded queue, explicit job lifecycle/status UI, per-session cancellation and result thumbnail/timestamp are not added here.
- Stale OCR results are discarded when ROM SHA changes. Same-ROM reset/close/reopen session identity is not separately represented by a session ID.
- No full runtime concurrency matrix, prolonged session, real-model concurrent play test, device-disconnect recovery, or before/after benchmark was performed. Result classification remains PARTIAL rather than claiming those criteria.
