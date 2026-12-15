# ADV-00 — Especificação: Project Audit V3

- **Data**: 2026-12-15
- **Commit base**: `2ab9945`
- **Origem**: `EXP-00..23`, `CON-00..19`, `KB-UI-02`, `KB-AUX-QA-02`

## 1. Objetivo

Estabelecer um inventário verificável do código real do KotobaBoy (Angular 22, Tauri 2, Rust 1.98.1, mGBA 0.10.5, SQLite schema v31, Python 3.12, Vitest, Playwright Web e Desktop CDP), cruzar cada uma das 24 fases `ADV-00..ADV-23` com implementações e lacunas reais, reforçar o validador central com detecção de ciclos e reproduzir o baseline atual de QA.

## 2. Requisitos atendidos

- `ADV-00-R01`: Inventário real de rotas (`29`), páginas (`25`), componentes compartilhados (`7`), serviços (`32`), specs unitários (`66`), specs E2E (`16`), crates Rust (`9`), schema SQLite (`v31` em `crates/storage/src/migrations.rs`) e scripts/workflows.
- `ADV-00-R02`: Cruzamento das 24 fases `ADV-00..ADV-23` em [docs/consolidation/adv-status.json](../../consolidation/adv-status.json) com identificação explícita de lacunas (`EXP-01A` vídeo-only WebM, ausência de corpus rotulado, ausência de decoders VRAM/tiles, ausência de `data/models/manga-ocr-base` local, bloqueios `EXP-18`/`EXP-21B`/`EXP-21C`).
- `ADV-00-R03`: Reprodução real das suítes `Security`, `Upgrade`, `Desktop`, `Web`, `Performance` e `test:architecture` + `validate-consolidation.test.mjs`.
- `ADV-00-R04` / `R05` / `R06`: Mapeamento de licenças/dados, governança `.agents/`, baseline UI-V2 e backlog central validado sem ciclos.

## 3. Casos de teste obrigatórios

- `ADV-00-T01`: [scripts/validate-consolidation.test.mjs](../../../scripts/validate-consolidation.test.mjs) valida rejeição de ID duplicado, dependência inexistente, ciclo de dependências e `VERIFIED` sem evidência.
- `ADV-00-T02`: Execução real de `.\scripts\qa.ps1` (`Security`, `Upgrade`, `Desktop`, `Web`, `Performance`) e `npm test`.
- `ADV-00-T03`: Cobertura completa de `ADV-00..ADV-23` em `adv-status.json` e `CON-01..CON-19` em `status.json`.
- `ADV-00-T04`: Smoke Desktop real (`desktop-smoke.spec.ts` + `desktop-runtime.spec.ts`) e suíte opt-in isolada com `firered.gba` (`BPRJ`, `JPN`).
