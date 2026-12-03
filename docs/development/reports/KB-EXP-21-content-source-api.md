# KB-EXP-21 — Content Source API

**Status: PARCIAL.** A local text source now uses the existing Japanese language pipeline without starting the emulator or OCR runtime. Persistent source/capture history and shared learning provenance are not implemented.

## Implemented

- `/reading-sources` accepts pasted text or a user-selected `.txt` file, capped at 200,000 UTF-16 code units / 800 KiB before parsing.
- Line endings and Unicode NFC are normalized. The text content receives a stable SHA-256 identity for the current page session.
- Capability contract explicitly identifies `local-text`; text analysis is available while frames, replay and OCR are unavailable. Analysis calls existing local tokenization and grammar commands; no remote request or filesystem path is exposed to Tauri.
- Feature keeps source text in component memory only. Clearing the page discards it; it is not persisted or included in logs/exports.

## Evidence

- Utility tests cover newline normalization, stable content identity, capability boundaries and size/empty rejection.
- `npm test -- --watch=false` passed 18 files / 57 tests.
- `npm run check` passed: architecture 127 TS files, architecture 9/9, Angular 57/57, formatting/lint, Rust fmt/Clippy/workspace tests.
- `npm run build` passed Angular production and Tauri Release locked. Existing emulator SCSS budget warning is 10.72 KiB / 8 KiB.

## Limitations

No persisted `ContentSource` / `ContentCapture`, dialog migration, source position, image capture flow, OCR without a game, profile-linked evidence, vocabulary/card creation, translation in this feature or source removal policy. Those features require a stable provenance schema and safe asset lifecycle before they can share the learning engine. Reading formats are covered in KB-EXP-21A.
