# ADV-02 — Relatório de implementação e validação

- Data, revisão/diff, máquina e versões: 2026-12-15, pós-`9bae514`, Windows x64, Rust `1.98.1`, Angular `^22.3.0`.
- Especificação e requisitos de origem (EXP/CON/ADV): [ADV-02.md](../specifications/ADV-02.md) (`ADV-02-R01`..`R06`).
- Status: **PARCIAL** (decoders 2bpp/4bpp/BGR555/char-table, resolver híbrido e testes unitários/concorrência aprovados; modelo Manga OCR local e corpus holdout autorizado permanecem ausentes nesta máquina).
- Arquivos criados/alterados:
  - `crates/ocr-runtime/src/extraction.rs`, `lib.rs`
  - `apps/desktop/src/app/features/ocr-lab/models/hybrid-extraction.model.ts`
  - `apps/desktop/src/app/features/ocr-lab/utils/hybrid-extraction.util.ts`, `.spec.ts`
  - `docs/consolidation/adv-status.json`

| Requisito | Estado inicial | Implementação | Teste | Evidência | Estado final | Bloqueio |
|---|---|---|---|---|---|---|
| ADV-02-R01..R04 | PARTIAL | Decoders 2bpp/4bpp/BGR555/char-table + `resolve_extraction_candidates` | `extraction::tests` (3/3), `hybrid-extraction.util.spec.ts` (1/1) | `cargo test`, `npm test` | AUTOMATED_PASS | — |
| ADV-02-R05..R06 | PARTIAL | Concorrência Web (`ocr-concurrency.spec.ts`); OCR real local sem modelo | `ocr-concurrency.spec.ts` (3/3) | `firered-ocr.spec.ts` (`SKIPPED`) | PARTIAL | `data/models/manga-ocr-base` ausente |

## Checkpoint

- `ADV-02` validado com `cargo fmt`, `cargo clippy`, `cargo test -p kotobaboy-ocr-runtime`, `Security` e `Vitest`. Próxima fase: **ADV-03 — Game Font Studio**.
