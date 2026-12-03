# Desktop acceptance matrix

This matrix records the current evidence. `NOT RUN` means the feature has not been verified in the installed app; unit tests and source inspection do not count as a desktop pass.

| Console / feature | Status | Evidence or reason |
|---|---|---|
| GB video and keyboard | NOT RUN | Native fixture renders frames; no interactive installed-app visual test. |
| GBC video and keyboard | NOT RUN | Native fixture renders frames; no interactive installed-app visual test. |
| GBA video and keyboard | NOT RUN | Native fixture renders frames; save-state deterministic frame test passes. |
| Gamepad mapping | PASS | Angular tests cover standard GB/GBA mapping, analog dead zone, custom button mapping, collision swaps and release on focus loss. Keyboard remapping and collision swaps are covered (13 Angular tests total, including OCR preprocessing tests). |
| Physical gamepad | NOT RUN | No controller hardware test. |
| Audio output | PARTIAL | User confirmed audible output with the earlier homebrew-audio build. Volume/mute and pause/switch cleanup are implemented and tested. Current-code 30-minute soak passed with adaptive resampling at 2.30% underruns (<5%); current-build audible confirmation, device controls and latency remain open. |
| Save state | PARTIAL | GBA homebrew save/restore reproduces the same framebuffer; installed-app reopen not exercised. |
| SRAM | PARTIAL | Original GB fixture proves 8 KiB snapshot/restore; installed-app dirty-save across exit/relaunch not exercised. |
| OCR worker protocol | PASS | Python protocol tests pass 3/3; `doctor-ocr.ps1` passes with local environment. |
| OCR inference/cancel | PASS | Current-code live Rust integration passed cold/warm local Manga OCR, continued emulation/audio and cancelled an active inference. Short-run logs contained no worker diagnostics or local model path. The 30-minute soak with adaptive resampling also passed at 2.30% underruns. |
| OCR visible capture/correction | NOT RUN | UI offers original, nearest-neighbor 2x/4x/6x, gray + contrast 4x, and threshold 4x; preference persistence and pixel transforms are covered by tests. Installed-app capture and correction have not been visually exercised. |
| OCR capture provenance | PARTIAL | SQLite v4 records the locally stored original crop, hash, native ROI/frame size, preprocessing, model revision and worker duration. Direct tests cover PNG content-addressed persistence/idempotency, pruning, shared references and schema migration; installed-app capture-to-history UI remains unverified. |
| OCR preprocessing quality | PARTIAL | Offline app-aligned benchmark covered all six modes on seven generated fixtures (42 runs). Each mode got 3/6 text cases exact and hallucinated on the blank fixture; comparative CER and latency are in `docs/development/benchmarks/KB-06-ocr-preprocessing.md`. No game capture evaluated. |
| Japanese NLP | PASS | Lindera/IPADIC tests validate surface/lemma/reading/POS, UTF-8/UTF-16 offsets, conjugation metadata, versioned conservative particle hints, and no invented JLPT estimate. |
| JMdict/KANJIDIC2 lookup | PASS | SQLite build verified with 219,330 words/13,108 kanji and `猫`/`ねこ` entries. |
| Dialogue correction/history | PARTIAL | SQLite invalidates saved translations when corrected text changes; UI clears stale tokens/translation and ignores late results. Tests and app build pass; installed-app persistence/reopen not manually exercised. |
| Vocabulary save/list/remove | PARTIAL | SQLite deduplication, source-phrase retention after game removal, Tauri commands and Angular build pass; visible installed-app workflow not exercised. |
| Ollama provider | PARTIAL | Typed provider contract, offline Disabled provider, explicit second consent for up to three same-ROM/session prior dialogues (1,000-character cap), and cache lookup by source/context/provider/model/prompt v2 are implemented/tested; live qwen2.5:3b contextual translation and active-request cancellation pass. In-app opt-in and saved-history interaction remain unverified visually. |
| NSIS install/startup | PASS | Latest 26.59 MiB x64 installer with session context and reusable cache installed silently to `target/release/smoke-install-translation-context-cache-final` (exit 0); app stayed alive for five seconds and DB showed schema v5/session/context fields. Earlier installer smoke verified vocabulary, pause-on-capture, immersion, OCR provenance, capture cleanup, history deletion and schema v5. Installed `third-party/` contains 1,452 files, including notices, dependency inventory, SPDX texts and pinned mGBA source archive. Earlier package passed paths containing spaces and Unicode. CI runner smoke for installed startup/schema is configured but not yet executed remotely. |
| GitHub Actions | FAIL / FOLLOW-UP PENDING | Runs 47027676080 (`ad38b61`) and 47029529270 (`92f57fe`) failed in combined frontend/build steps. Runs 47034402097 (`852149d`) and 47039522123 (`623f71b`) passed through Angular production but failed in the separate `Rust desktop release build`; public check reports exit code 1 and logs returned 403 without authentication. Local `npm run build` passed; exact remote cause remains unknown and no green remote run exists. |

| EXP-12 generated study exercises | PARTIAL | Local cloze/kanji reading/TTS listening/sentence builder and glossary-backed exact meaning with EXP-08 projection are implemented; full `npm run check` and Angular/Tauri Release build pass; storage 33/33. Manual visual, keyboard, audio and vocabulary workflow QA remains. |

| EXP-12A kanji handwriting export | PARTIAL | Local sanitized SVG and transparent PNG exports contain user strokes only; export utility tests and full checks/build pass. Per-profile attempts and delete are implemented; EXP-08 writing evidence, manual visual save/delete/export QA remain. |
| EXP-20 backup and restore | PARTIAL | SQLite snapshot, read-only preview, validated staged migration/restore and pre-restore rollback file are implemented and covered by storage tests; interruption/power-loss recovery and desktop QA remain. |
| EXP-21 local reading sources | PARTIAL | TXT/PNG local analysis, bounded paged PNG with OCR, accessible region crop/OCR, per-profile reading position, and explicit text snapshot history (schema 19) are implemented; original images remain volatile; PDF/EPUB/CBZ, card/translation integration and desktop QA remain. |
| EXP-21A paged image sources | PARTIAL | Bounded local PNG page sets, natural filename order, RTL/LTR keyboard/button navigation, zoom/fit, per-page OCR and accessible local region crop/OCR are implemented; PDF/EPUB/CBZ, persistent page position and desktop QA remain. |
| EXP-22 quality gate | PARTIAL | Current automated checks pass: Angular 87/87, architecture 139 files/9 rules, Rust 105 active tests, OCR Python 4/4, benchmark data 1/1 and release build; current-build audible/desktop QA and remote CI state remain unverified. |
| EXP-23 release preparation | BLOCKED | Local build works and package smoke now checks current schema 19; CI install smoke, clean machine/upgrade, signed artifacts, legal review and EXP-22 gates remain incomplete. No release/tag published. |

## Measurements still required

Native runtime measurements on named Windows hardware are recorded in `docs/development/benchmarks/KB-05-native-runtime.md`: 56.28–57.59 FPS, zero skipped sequences, benchmark process CPU/working set, runtime input/save timing, and 96 kHz PCM. Still required: Tauri IPC latency, Tauri app CPU/memory under gameplay load (idle startup sample is in status), current-build audible confirmation/device latency, installed-app video/gameplay, physical gamepad, SRAM close/relaunch persistence, visual OCR/study/translation flow, offline behavior, and green remote GitHub Actions run.
