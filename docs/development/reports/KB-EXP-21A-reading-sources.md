# KB-EXP-21A — Fontes de leitura

**Status: PARCIAL.** The workspace currently reads plain text supplied by the user. No protected content is downloaded or extracted.

## Evidence

The `/reading-sources` page implements local TXT/pasted text with a 200,000 character bound, normalized newlines, stable content hash, Japanese tokenization and grammar candidates. The tests and full checks are recorded in [KB-EXP-21](KB-EXP-21-content-source-api.md).

## Unsupported formats and capabilities

CBZ, PDF, EPUB, visual novel adapters, page positions, RTL manga reading, page-region selection, translation/TTS/card linking and antisspoiler document context remain unavailable. A single local PNG is supported through the existing OCR pipeline, without pagination or page-region selection. No document library was added because each format needs separate parser safety limits, license review and realistic fixtures. HTML/script and archive path-traversal input is therefore not parsed at all.

Manual QA is pending for actual TXT imports in the desktop WebView, Unicode/large files and focus/keyboard accessibility. Future document support requires authorized fixtures and explicit provenance/rights metadata.

## Complemento PNG

O workspace agora aceita PNG local com limites de 8 MiB/16 MP e OCR pelo worker local, permitindo corrigir o texto e reutilizar a análise japonesa. A UI não implementa paginação nem seleção de regiões. A evidência automatizada cobre validação de cabeçalho/limites; OCR real continua no QA manual.
