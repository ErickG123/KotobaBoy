# Relatório KB-AUX-QA-02 — Validação Avançada com Pokémon FireRed (Opt-in Local)

Data: 2026-12-15

## 1. Identificação da ROM local

- **Arquivo**: `firered.gba` (estritamente local, ignorado pelo `.gitignore`)
- **Título interno**: `POKEMON FIRE`
- **Game code / Região**: `BPRJ` (`JPN` — versão japonesa) / Revisão `0`
- **Tamanho / SHA-256**: `16777216` bytes / `3d0c79f1627022e18765766f6cb5ea067f6b5bf7dca115552189ad65a5c3a8ac`
- **Checksum do header**: válido (`0x68`)

## 2. Infraestrutura implementada

- [local-rom.model.ts](../../../apps/desktop/e2e/models/local-rom.model.ts): contratos tipados de header GBA, `GameScenario`, `FrameObservation`, `AudioMetricsSnapshot` e `LocalCorpusSample`.
- [local-rom.util.ts](../../../apps/desktop/e2e/utils/local-rom.util.ts): inspeção do header, guarda opt-in (`KOTOBABOY_ENABLE_LOCAL_ROM_TESTS=1`), cópia isolada da ROM (garantindo ausência de `.sav` ao lado da ROM original) e registro em SQLite temporário.
- [game-scenario-runner.util.ts](../../../apps/desktop/e2e/utils/game-scenario-runner.util.ts): controle de botões GBA por bitmask, sincronização por quadros, captura de framebuffer/canvas, diagnósticos de áudio e leitura somente leitura de memória (`WRAM`, `IWRAM`, `VRAM`, `OAM`).
- [local-rom.fixture.ts](../../../apps/desktop/e2e/fixtures/local-rom.fixture.ts) e suítes em `apps/desktop/e2e/desktop/local-rom/{gameplay,audio,ocr,learning,performance}/`.
- Scripts `test:e2e:local-rom*` e `.\scripts\qa.ps1 -Suite LocalRom | LocalRomPerformance`.

## 3. Resultados medidos (`.\scripts\qa.ps1 -Suite LocalRom`)

| Suíte / Teste | Resultado | Observação |
|---|---|---|
| `firered-gameplay.spec.ts` (2 testes) | **2/2 PASS** | `240×160` não vazio, inputs `Start`/`A`, pausa/step, save state rápido + slot nomeado `slot-1`, leitura `WRAM`/`IWRAM`/`VRAM`/`OAM`, zero `.sav` na raiz |
| `firered-audio.spec.ts` (1 teste) | **1/1 PASS** | `96000 Hz`, `2` canais, `producedFrames` crescente, mute/unmute, volume e pausa sem `outputError` |
| `firered-learning.spec.ts` (1 teste) | **1/1 PASS** | `analyze_japanese`, `analyze_japanese_grammar`, `lookup_japanese_word` e persistência `save_vocabulary`/`list_vocabulary` vinculada ao SHA-256 |
| `firered-benchmark.spec.ts` (1 teste) | **1/1 PASS** | `58.80 FPS` normal / `57.00 FPS` sob carga `WRAM`+`NLP` |
| `firered-ocr.spec.ts` (1 teste) | **1 SKIPPED** | `ocr_status=false` (worker/modelo Manga OCR não provisionado localmente); estrutura `LocalCorpusSample` validada |

## 4. Limitações e status final

- **Status**: **PARCIAL** — gameplay, framebuffer `240×160`, controles, save state, leitura de memória, áudio PCM/IPC, NLP/persistência e benchmark real passaram no binário Desktop Tauri + mGBA; a etapa de inferência OCR real na ROM permanece **NOT_RUN / SKIPPED** até provisionamento local de `services/ocr-worker/.venv` + `data/models/manga-ocr-base`, e a audibilidade física continua exigindo confirmação humana (`MQA-001`).
