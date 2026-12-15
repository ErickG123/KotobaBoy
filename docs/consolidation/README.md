# Consolidação 2.0 — Controle Centralizado (CON-00 .. CON-19)

Este diretório é a fonte de verdade versionada para rastrear o fechamento das expansões `EXP-00` a `EXP-23`, pendências técnicas, QA automatizado (Playwright Web/Desktop, Vitest, Cargo Test, Pytest), QA manual/hardware e preparação da Release 2.0.

## Estrutura

- `status.json`: registro estruturado de todos os itens (`id`, `sourcePhase`, `category`, `status`, `dependencies`, `acceptanceCriteria`, `evidence`, `blockers`, `nextAction`).
- `traceability-matrix.csv`: visão tabular para auditoria rápida.
- `reports/`: relatórios por ciclo (`CON-00-inventory.md`, etc.).

## Regras de estado

- `IMPLEMENTED` **não** equivale a `VERIFIED`.
- `VERIFIED` exige evidência reproduzível registrada em `evidence` (validado automaticamente por `node scripts/validate-consolidation.mjs`).
- `NOT_APPLICABLE` exige justificativa objetiva em `blockers` ou `evidence`.
- `DEFERRED_APPROVED` exige aprovação explícita do responsável pelo projeto.

## Validação automatizada

```powershell
node scripts/validate-consolidation.mjs
```
