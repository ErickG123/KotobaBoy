# ADV-00 — Relatório de implementação e validação

- Data, revisão/diff, máquina e versões: 2026-12-15, base `2ab9945`, Windows x64, Angular `^22.3.0`, TypeScript `~6.0.2`, Tauri `2`, Rust `1.98.1` (`edition = "2024"`), mGBA `0.10.5`, SQLite schema `v31` (`crates/storage/src/migrations.rs`), Python `3.12`.
- Especificação e requisitos de origem (EXP/CON/ADV): [ADV-00.md](../specifications/ADV-00.md) (`ADV-00-R01`..`R06`, `EXP-00..23`, `CON-00..19`, `KB-UI-02`, `KB-AUX-QA-02`).
- Status: **CONCLUÍDO** (para a auditoria ADV-00; fases `ADV-01..ADV-23` seguem em seus respectivos estados em `adv-status.json`).
- Baseline e evidências anteriores: `2ab9945` com `docs/consolidation/status.json` (31 itens EXP/CON) e `docs/advanced/` reorganizado (removida pasta `docs/KotobaBoy_ADV/`).
- Decisões/ADRs e alterações de contrato: estendido `scripts/validate-consolidation.mjs` com detecção de ciclos DFS 3-cores e suporte a `adv-status.json` sem alterar contratos de produção.
- Arquivos criados/alterados:
  - [scripts/validate-consolidation.mjs](../../../scripts/validate-consolidation.mjs)
  - [scripts/validate-consolidation.test.mjs](../../../scripts/validate-consolidation.test.mjs)
  - [docs/consolidation/adv-status.json](../../consolidation/adv-status.json)
  - [docs/advanced/specifications/ADV-00.md](../specifications/ADV-00.md)
  - `docs/advanced/` (reorganização de `docs/KotobaBoy_ADV/` para `docs/advanced/`)

| Requisito | Estado inicial | Implementação | Teste | Evidência | Estado final | Bloqueio |
|---|---|---|---|---|---|---|
| ADV-00-R01 | PARTIAL | Inventário real: 29 rotas, 25 páginas, 7 componentes, 32 serviços, 66 specs Vitest, 16 specs E2E, 9 crates, schema v31 | `check-architecture.mjs`, `ng lint` | `ADV-00.md` | AUTOMATED_PASS | — |
| ADV-00-R02 | PENDING_AUDIT | Cruzamento das 24 fases ADV com EXP/CON e lacunas reais | `validate-consolidation.mjs` | `docs/consolidation/adv-status.json` | AUTOMATED_PASS | — |
| ADV-00-R03 | PARTIAL | Reprodução real de Security, Upgrade, Desktop, Web | `qa.ps1` | Tabela de comandos abaixo | AUTOMATED_PASS | — |
| ADV-00-R04 | PARTIAL | Bloqueios EXP-18, EXP-21B, EXP-21C e EXP-23 preservados | `validate-consolidation.mjs` | `adv-status.json` | AUTOMATED_PASS | Gates legais/hardware/assinatura |
| ADV-00-R05 | PARTIAL | Governança `.agents/` e schema v31 verificados | `check-governance.ps1`, `kotobaboy_storage` | `KB-AUX-AGENTS-01`, `migrations.rs` | AUTOMATED_PASS | — |
| ADV-00-R06 | PARTIAL | Backlog central `status.json` + `adv-status.json` sem ciclos | `validate-consolidation.test.mjs` (5/5) | `adv-status.json`, `CON-QA-manual-script.md` | AUTOMATED_PASS | — |

| Comando | Ambiente | Exit code | Pass/fail/skip | Duração | Artefato |
|---|---|---|---|---|---|
| `node --test scripts/validate-consolidation.test.mjs` | Node 24.18.0 | 0 | 5 pass / 0 fail | 88ms | `scripts/validate-consolidation.test.mjs` |
| `.\scripts\qa.ps1 -Suite Security` | Windows x64 | 0 | PASS (15 docs, 4 skills, 31 CON, 24 ADV, 239 TS, lint) | — | `scripts/check-governance.mjs` |
| `.\scripts\qa.ps1 -Suite Upgrade` | Rust 1.98.1 | 0 | 65 pass / 0 fail | — | `crates/storage/src/lib.rs` |
| `.\scripts\qa.ps1 -Suite Desktop` | WebView2 CDP | 0 | 2 pass / 6 skip (`@local-rom` opt-in) | — | `playwright-report/desktop/` |
| `.\scripts\qa.ps1 -Suite Web` | Chromium | 0 | 30 pass / 0 fail | 40.0s | `playwright-report/web/` |

## Métricas

- Inventário observado em `2ab9945`: `29` rotas, `25` páginas, `7` componentes compartilhados, `32` serviços Angular, `66` arquivos `.spec.ts`, `16` specs Playwright (`e2e/web/` + `e2e/desktop/`), `9` crates Rust, SQLite schema `v31`.
- Distribuição `adv-status.json` (24 fases): `2` `AUTOMATED_PASS` (`ADV-00`, `ADV-20`), `17` `PARTIAL`, `4` `MISSING` (`ADV-03`, `ADV-07`, `ADV-13`, `ADV-15`), `1` `BLOCKED` (`ADV-23`).

## QA manual, dados e licenças

- Itens manuais e de hardware permanecem `PENDING` em [CON-QA-manual-script.md](../../consolidation/manual-qa/CON-QA-manual-script.md) (`MQA-001`..`MQA-010`).
- Bloqueios legais/segurança preservados: `EXP-18` (plugins externos), `EXP-21B` (SNES), `EXP-21C` (NDS) e `EXP-23` (assinatura de código/Release).

## Regressões e riscos

- Nenhuma regressão encontrada no baseline atual (`30/30` Web, `2/2` Desktop, `65/65` Storage).
- Worker/modelo Manga OCR local não provisionado nesta máquina (`ocr_status=false`).

## Checkpoint

- `ADV-00` concluído e validado; pasta `docs/KotobaBoy_ADV/` reorganizada em `docs/advanced/`.
- Próxima fase recomendada pelo roteiro: **ADV-01 — Game Compatibility Center** (aguardando confirmação do operador; nenhum commit/push realizado).
