# Relatório Consolidado — Consolidação 2.0 (CON-00, CON-01, CON-02 e CON-18)

Data: 2026-12-15

## Resumo executivo

- **CON-01 (Playwright & QA)**: Suíte Web (29/29) e Desktop WebView2 CDP (2/2 com SQLite isolado via `KOTOBABOY_APP_DATA_DIR`) aprovadas; central de QA [scripts/qa.ps1](../../../scripts/qa.ps1) funcional.
- **CON-18 / Acessibilidade**: Corrigidas violações `serious` do `@axe-core/playwright` (`--kb-text-muted` para `#8c98a6` e `aria-label` condicional na sidebar recolhida); suíte `@accessibility` passa **5/5** com zero violações `critical` e `serious`.
- **CON-02 / Benchmark nativo**: Executado `emulator-runtime --example benchmark` nas 4 fixtures homebrew (58.12–59.00 FPS, 0 quadros saltados, PCM 93.4–94.8 kHz); resultados registrados em [CON-02-paired-runtime.md](../benchmarks/CON-02-paired-runtime.md).
- **CON-18 / Schema v31**: Validadas as migrations incrementais e testes de storage (`crates/storage`, 65/65 testes).
- **Governança**: `AGENTS.md`, `.agents/` e `scripts/check-governance.ps1` consolidados e aprovados.
- **QA Manual e Hardware**: Organizado em [CON-QA-manual-script.md](../manual-qa/CON-QA-manual-script.md) (`MQA-001` a `MQA-010`, todos `PENDING` aguardando execução humana).

## Pendências restantes por natureza

1. **Externas / Datasets / Revisão Humana (`PARTIAL`)**: corpus rotulados autorizados (`EXP-02`, `EXP-03`, `EXP-09`), base JLPT com licença verificada (`EXP-07`, `EXP-14`), rubricas humanas (`EXP-12`, `EXP-15`), decisão de muxer A/V (`EXP-01A`), catálogo assinado/empacotado (`EXP-17`), decoders VRAM/OAM (`EXP-04`, `EXP-16`), Portable Mode completo (`EXP-20`) e hospedagem HTTPS (`EXP-20A`).
2. **Hardware e QA Manual (`PARTIAL`)**: itens `MQA-001` a `MQA-010` (áudio audível, desconexão de dispositivo, gamepad físico, caneta/toque, DPI/fullscreen, TTS/microfone, Anki e upgrade NSIS).
3. **Bloqueadores formais (`BLOCKED`)**: `EXP-18` (plugins externos sem sandbox), `EXP-21B` (SNES legal/ABI), `EXP-21C` (NDS GPLv3/firmware) e `EXP-23` (Release 2.0 aguardando CON-18 + assinatura de código).
