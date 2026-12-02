# KB-05 native runtime benchmark

Date: 2026-12-02  
Host: Windows x64, Intel Core i5-12400 (6C/12T), AMD Radeon RX 6600, 16,512,432 KiB visible RAM.  
Build: Rust release profile, pinned mGBA 0.10.5 commit `26b7884bc25a5933960f3cdcd98bac1ae14d42e2`.  
Command: `cargo run -p emulator-runtime --example benchmark --release -- 360`

The benchmark used locally generated homebrew fixtures under the ignored `tests/fixtures/generated` directory. It collected 360 frames per fixture, observed frame intervals, runtime input command latency, save-state latency and SRAM snapshot latency. Audio frames are stereo frames drained from the native runtime queue.

| Fixture | FPS | Frame interval p50/p95 (ms) | Skipped frames | Stereo PCM frames | Source rate | Input p50/p95 (µs) | State save p50/p95 (µs) | SRAM snapshot |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| GB | 56.30 | 15.869 / 31.835 | 0 | 578,531 | 96,000 Hz | 41 / 99 | 60 / 119 | 0 bytes |
| GBC | 56.28 | 15.939 / 31.982 | 0 | 578,531 | 96,000 Hz | 48 / 93 | 19 / 98 | 0 bytes |
| GBA | 57.59 | 15.664 / 31.540 | 0 | 577,253 | 96,000 Hz | 40 / 133 | 98 / 382 | not applicable |
| GB save fixture | 56.45 | 15.858 / 31.469 | 0 | 578,531 | 96,000 Hz | 37 / 89 | 36 / 225 | 8,192 bytes; p50/p95 7 / 44 µs |

## Native process resource sample

The same four-fixture run was sampled from PowerShell with `Get-Process` every 200 ms (132 samples over 28.2 seconds). The benchmark executable averaged 9.6 MiB working set and peaked at 10.4 MiB; sampled process CPU time was 3.17 seconds. This is approximately 11.2% of one logical CPU, or 0.9% of the machine's 12-logical-processor capacity over the full wall interval. It measures `benchmark.exe`, not the installed Tauri application's memory or CPU use.

The benchmark exposed a frontend contract defect: mGBA emits audio at 96 kHz while the Web Audio path labeled buffers as 44.1 kHz. The native ABI now exposes the source rate, IPC audio packets include it, and the UI schedules each packet at that rate. Rust packet serialization and Angular parsing tests cover the header and stereo PCM layout.

## Scope and limits

These are native runtime measurements on synthetic fixtures. Frame intervals include thread scheduling and polling. Input and save timings measure calls through the Rust runtime API, not Tauri IPC. SRAM timing measures an in-memory mGBA snapshot, not filesystem persistence. The measured PCM drain rate is not an audio quality or audible latency measurement. No Tauri window, physical gamepad, speaker output, or installed-app persistence was measured here.

## Commands and results

- `cargo fmt --all` — passed.
- `npm test -- --watch=false` — passed, 7 Angular tests.
- `ninja -C native/build/mgba-x64-release -t clean` — cleared generated native build artifacts so the changed ABI header was rebuilt.
- `./scripts/build-mgba.ps1 -Configuration Release` — passed; CTest 1/1. The first incremental run failed because the existing smoke executable retained the previous ABI; a clean rebuild resolved it.
- `cargo test --workspace` — passed; live OCR cancellation and live Ollama tests are ignored by default and had prior separate live runs.
- `cargo run -p emulator-runtime --example benchmark --release -- 360` — passed for all four fixtures. A PowerShell `Get-Process` sample at 200 ms intervals captured benchmark process CPU and working set.
- `cargo clippy --workspace --all-targets -- -D warnings` — first run identified two modulo style warnings in the new benchmark; changed them to `is_multiple_of`. Rerun required.

## Installed app idle startup sample (2026-12-02)

The installed NSIS build was sampled for five seconds after launch (20 samples, no ROM loaded). The Tauri process averaged and peaked at 27.1 MiB working set. The process tree including WebView2 descendants averaged 373.3 MiB and peaked at 377.7 MiB across up to seven processes (summed working sets can double-count shared pages); aggregate CPU time increased by 0.312 s. These are idle startup figures, not gameplay/OCR load and not an IPC latency measurement.
