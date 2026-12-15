# Benchmark Prospectivo — Pokémon FireRed (Desktop Real Tauri + WebView2)

Data: 2026-12-15
Comando: `.\scripts\qa.ps1 -Suite LocalRomPerformance`
ROM: `firered.gba` (`POKEMON FIRE`, `BPRJ` / `JPN`, Rev `0`, `16 MiB`, SHA-256 `3d0c79f1627022e18765766f6cb5ea067f6b5bf7dca115552189ad65a5c3a8ac`)

## Resultados medidos (mesma sessão isolada)

| Cenário | Quadros | Duração (s) | FPS | PCM produzido (frames) | Underruns (delta) |
|---|---|---|---|---|---|
| Cenário A — Execução normal | 145 | 2.466 | 58.80 | 745793 | 5540 |
| Cenário B — Execução + `read_emulator_memory` (`wram`) + `analyze_japanese` | 293 | 5.140 | 57.00 | 522363 | 8680 |

## Limitações

- Cenários com Manga OCR real, tradução Ollama e gravação A/V sincronizada não puderam ser executados nesta máquina porque o worker/modelo Manga OCR não está provisionado (`ocr_status=false`).
