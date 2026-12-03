# KB-EXP-21A — Fontes de leitura

**Status: PARCIAL.** Local TXT/PNG reading is available. The new image-page flow accepts bounded PNG sets, navigates pages and runs local OCR on the selected page; document archives and persistent positions remain unsupported.

## Evidence

The `/reading-sources` page implements local TXT/pasted text with a 200,000 character bound, normalized newlines, stable content hash, Japanese tokenization and grammar candidates. The tests and full checks are recorded in [KB-EXP-21](KB-EXP-21-content-source-api.md).

## Unsupported formats and capabilities

CBZ, PDF, EPUB, visual novel adapters, persistent page positions, OCR region selection, translation/TTS/card linking and antisspoiler document context remain unavailable. Up to 50 user-selected local PNG pages (64 MiB total, 8 MiB/16 MP per page) are supported in volatile session memory; pages are ordered by natural filename and OCR runs locally for the first/current page. No archive parser was added, so HTML/script and archive path traversal are not accepted.

Manual QA is pending for actual TXT imports in the desktop WebView, Unicode/large files and focus/keyboard accessibility. Future document support requires authorized fixtures and explicit provenance/rights metadata.

## Complemento PNG multipagina ? 2026-12-03

The reader accepts multiple user-provided PNG pages, orders them naturally by filename, previews one page at a time, supports RTL/LTR navigation by button or arrow keys, bounded zoom (50-250%) and fit-to-width, and reuses local OCR for the selected page. Files stay in memory with count/aggregate-byte limits; object URLs are revoked when pages are replaced or the view closes. PDF/EPUB/CBZ, region selection and persistent reading position remain unsupported.

The EXP-21 follow-up adds explicit per-profile text snapshots to a local history. A saved image source retains only the OCR text and metadata/hash, never the PNG bytes or original path. Saving, reopening and deleting history are manual actions. See [KB-EXP-21](KB-EXP-21-content-source-api.md) for schema 18 and validation evidence.

- `npm run check`: passou com arquitetura 138 TS, testes de arquitetura 9/9, Angular 80/80, Rust workspace 101 ativos/3 integracoes live opcionais ignoradas, format, lint, rustfmt e Clippy.
- `npm run build`: Angular production e Tauri Release locked passaram. Aviso preexistente do emulador: SCSS 10,90 KiB/8 KiB.
