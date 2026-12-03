# KB-EXP-21A — Fontes de leitura

**Status: PARCIAL.** The workspace currently reads plain text supplied by the user. No protected content is downloaded or extracted.

## Evidence

The `/reading-sources` page implements local TXT/pasted text with a 200,000 character bound, normalized newlines, stable content hash, Japanese tokenization and grammar candidates. The tests and full checks are recorded in [KB-EXP-21](KB-EXP-21-content-source-api.md).

## Unsupported formats and capabilities

Images/CBZ, PDF, EPUB, visual novel adapters, page positions, RTL manga reading, page-region selection, OCR pipeline integration, translation/TTS/card linking and antisspoiler document context remain unavailable. No document library was added because each format needs separate parser safety limits, license review and realistic fixtures. HTML/script and archive path-traversal input is therefore not parsed at all.

Manual QA is pending for actual TXT imports in the desktop WebView, Unicode/large files and focus/keyboard accessibility. Future document support requires authorized fixtures and explicit provenance/rights metadata.
