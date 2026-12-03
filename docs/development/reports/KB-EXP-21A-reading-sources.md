# KB-EXP-21A — Fontes de leitura

**Status: PARCIAL.** Local TXT/PNG reading is available. The new image-page flow accepts bounded PNG sets, navigates pages and runs local OCR on the selected page; document archives and persistent positions remain unsupported.

## Evidence

The `/reading-sources` page implements local TXT/pasted text with a 200,000 character bound, normalized newlines, stable content hash, Japanese tokenization and grammar candidates. The tests and full checks are recorded in [KB-EXP-21](KB-EXP-21-content-source-api.md).

## Unsupported formats and capabilities

CBZ, PDF, EPUB, visual novel adapters, persistent page positions, translation/TTS/card linking and antisspoiler document context remain unavailable. OCR by selected region is now supported for PNG pages. Up to 50 user-selected local PNG pages (64 MiB total, 8 MiB/16 MP per page) are supported in volatile session memory; pages are ordered by natural filename and OCR runs locally for the first/current page. No archive parser was added, so HTML/script and archive path traversal are not accepted.

Manual QA is pending for actual TXT imports in the desktop WebView, Unicode/large files and focus/keyboard accessibility. Future document support requires authorized fixtures and explicit provenance/rights metadata.

## Complemento PNG multipagina ? 2026-12-03

The reader accepts multiple user-provided PNG pages, orders them naturally by filename, previews one page at a time, supports RTL/LTR navigation by button or arrow keys, bounded zoom (50-250%) and fit-to-width, and reuses local OCR for the selected page. Files stay in memory with count/aggregate-byte limits; object URLs are revoked when pages are replaced or the view closes. PDF/EPUB/CBZ and persistent reading position remain unsupported; local region OCR is now available.

The EXP-21 follow-up adds explicit per-profile text snapshots to a local history. A saved image source retains only the OCR text and metadata/hash, never the PNG bytes or original path. Saving, reopening and deleting history are manual actions. See [KB-EXP-21](KB-EXP-21-content-source-api.md) for schema 18 and validation evidence.

## Complemento: OCR por região — 2026-12-03

As páginas PNG agora aceitam seleção por arraste, recorte local em canvas e OCR somente da região escolhida. O recorte preserva os limites de 16 megapixels e 8 MiB também após a codificação; buffers de canvas e `ImageBitmap` são liberados ao final. Teclado: Enter cria uma seleção central, setas movem, Shift+setas redimensionam, Escape limpa. Os testes cobrem geometria invertida, coordenadas normalizadas→pixels, limites do recorte, interação da tela e encaminhamento apenas do recorte para o comando OCR. OCR com worker real e QA visual permanecem pendentes. O guia de uso e QA inclui selecao por arraste/teclado, verificacao do recorte encaminhado e checagem de responsividade.

- `npm run check`: passou com arquitetura 139 arquivos TS, testes de arquitetura 9/9, Angular 85/85, Rust workspace 103 ativos/3 integracoes live opcionais ignoradas, format, lint, rustfmt e Clippy.
- `npm run build`: Angular production e Tauri Release locked passaram. Aviso preexistente do emulador: SCSS 10,90 KiB/8 KiB.
