# Architecture overview

## Current application

KotobaBoy is a local-first Windows x64 desktop study app built with Angular, Tauri 2, Rust and a pinned mGBA C core. The app accepts user-selected GB/GBC/GBA ROM files; it does not distribute ROMs or BIOS.

```text
Angular WebView
  | Tauri IPC: controls, frame/audio batches, OCR, study and dictionary commands
Tauri Rust application
  | emulator-runtime worker owns the core thread
emulator-mgba Rust adapter
  | narrow C ABI, fixed-size buffers and explicit status values
mGBA static core

Local app data: SQLite catalog/history, per-ROM state/SRAM files, optional dictionary DB
Optional local processes: Python OCR worker; Ollama on loopback after explicit text opt-in
```

## Emulator

The emulator runtime owns the mGBA handle on a dedicated thread. Commands use a bounded synchronous channel. Frame timing comes from the active core. Native frames are copied to bounded RGBA snapshots for Canvas. Interleaved 96 kHz stereo PCM is sent to a bounded SPSC ring buffer consumed by a native CPAL output callback; the callback resamples to the default device rate and applies volume/mute atomically. No PCM batches cross Tauri IPC. The mGBA shim explicitly configures a nonzero source volume because mGBA's zero-initialized core otherwise produces silence. Settings expose source samples, selected output device/configuration, callback frames, underruns, drops and queue occupancy. These counters show the software path, not physical audibility; manual validation is still pending. Keyboard and standard Gamepad API states map to GB/GBC/GBA keys.

Save states and SRAM are local and bound to the ROM SHA-256. SRAM checkpoints are atomically written every five seconds, before changing ROM, and during window close. The current implementation is not yet verified with an audible session or physical gamepad.

## Study flow

1. The user selects a ROM and a screen region.
2. The optional persistent local Python worker recognizes the crop off the Tauri main thread; the user reviews/corrects its output. The UI awaits the asynchronous command response while remaining interactive, and discards the result if the ROM session generation or ROM identity has changed.
3. Lindera/IPADIC segments Japanese locally. JMdict and KANJIDIC2 queries use a read-only SQLite database imported from hash-pinned sources.
4. Dialogues, corrections, vocabulary entries with their source phrases, and optional translations are stored locally and can be browsed by game.
5. Optional Ollama translation sends only the reviewed Japanese text to `127.0.0.1` after explicit consent. ROMs, frames, saves and file paths are excluded.

## Privacy and lifecycle

- No telemetry is configured. ROMs, frames and saves are not sent to remote services.
- OCR model and Python environment are separate optional local components; they are not bundled in the NSIS package.
- Ollama redirects and environment proxies are disabled in the loopback client.
- Tauri exposes explicit commands; there is no generic shell or remote filesystem command.
- SQLite uses versioned migrations; dictionary files open read-only.

## Validation limits

Native fixtures, Rust/Angular tests, data import, package installation and basic process startup have passed. Visual play, audio audibility/latency, physical gamepad, installed-app SRAM persistence, OCR capture/correction interaction, full study-flow interaction and remote CI remain unverified. The real-model OCR cancellation test passed; it does not verify capture UI behavior. See the [acceptance matrix](../development/acceptance-matrix.md) and [development status](../development/status.md).



## Mobile companion PWA

The browser target is limited by route matching to `/companion-mobile`; desktop/Tauri routes are rejected before their page components load. Its Angular service worker pre-caches a small shell and fetches route chunks on demand, with no remote data groups. Static output requires an HTTPS host and SPA navigation fallback; the repository does not start a LAN server or expose desktop IPC to the PWA. Versioned card, selected vocabulary and individually selected dialogue-text packages move only by explicit file import/export; game hashes and capture metadata are omitted, and source phrases require opt-in. The mobile review backup contains cards, vocabulary and review events, but deliberately excludes selected dialogue history. It preserves event IDs/causal parents, validates/recomputes the schedule and rejects concurrent branches without writing. The backup transfers only between mobile companions and does not update the desktop SRS database. There is no pairing or network sync. Device install, airplane-mode use, accessibility and HTTPS-host behavior still need manual validation.
