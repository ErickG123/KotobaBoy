---
name: release-validation
description: Executar Quality Gates consolidados, validar status CON/EXP e verificar bloqueadores antes de preparar a Release 2.0.
---

# Skill: Validação de Release e Consolidação

## Quando usar
- Ao auditar pendências `CON-*`/`EXP-*` ou verificar prontidão para release.

## Processo
1. Consulte `docs/consolidation/status.json`, `docs/consolidation/traceability-matrix.csv` e `docs/development/acceptance-matrix.md`.
2. Execute `.\scripts\check-governance.ps1` e `node scripts/validate-consolidation.mjs`.
3. Execute as suítes aplicáveis via `.\scripts\qa.ps1 -Suite Security|Web|Desktop|Native|Upgrade`.
4. Confirme que bloqueadores (`EXP-18`, `EXP-21B`, `EXP-21C`, assinatura digital e QA manual pendente) permanecem explicitamente registrados e nunca aprove itens sem evidência real.
