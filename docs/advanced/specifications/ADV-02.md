# ADV-02 — Especificação: Hybrid Extraction Engine V2

- **Data**: 2026-12-15
- **Origem**: `EXP-02`, `EXP-03`, `EXP-04`, `EXP-16`, `CON-04`, `CON-05`, `KB-RUNTIME-01`
- **Dependências**: `ADV-00`, `ADV-01`

## 1. Implementação

- **Decoders e contrato híbrido Rust** ([extraction.rs](../../../crates/ocr-runtime/src/extraction.rs)):
  - `decode_2bpp_tile` (GB 16 bytes), `decode_4bpp_tile` (GBA 32 bytes com `flip_h`/`flip_v`), `decode_tile` (rejeita modos desconhecidos com `UnsupportedMode`), `decode_bgr555_palette` (RGBA8 com índice 0 transparente opt-in).
  - `decode_char_table_text`: decodificação declarativa vinculada a `rom_sha256`, `terminator` e `max_len` (rejeita `RomHashMismatch` e `UnmappedByte`).
  - `resolve_extraction_candidates`: preserva proveniência e evita auto-seleção quando há divergência entre métodos.
- **Contrato e resolver Angular** ([hybrid-extraction.model.ts](../../../apps/desktop/src/app/features/ocr-lab/models/hybrid-extraction.model.ts), [hybrid-extraction.util.ts](../../../apps/desktop/src/app/features/ocr-lab/utils/hybrid-extraction.util.ts)).

## 2. Limites

- Nenhum offset comercial presumido para `firered.gba`; leitura de memória nativa continua usando o shim ABI v4 (`emulator-mgba`).
- Worker/modelo Manga OCR não está provisionado localmente nesta máquina (`ocr_status=false`).
