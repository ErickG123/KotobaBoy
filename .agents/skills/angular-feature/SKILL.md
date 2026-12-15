---
name: angular-feature
description: Implementar ou refatorar páginas, componentes, serviços, modelos e utilitários Angular no KotobaBoy seguindo a arquitetura feature-based.
---

# Skill: Feature e Refatoração Angular

## Quando usar
- Ao criar ou alterar código em `apps/desktop/src/app/`.

## Regras obrigatórias
- Leia `.agents/rules/angular.md` e `.agents/rules/testing.md` antes de editar.

## Processo
1. Identifique a fronteira (`core/`, `shared/` ou `features/<dominio>/`).
2. Mantenha templates em `.html` e estilos em `.scss` externos; coloque todas as `interface` de produção em `.model.ts`.
3. Centralize IPC Tauri em `TauriBridgeService` ou adapters da feature.
4. Crie ou atualize testes Vitest (`.spec.ts`) e avalie cobertura Playwright em `apps/desktop/e2e/web/`.
5. Valide com `npm run check:architecture`, `npm run test:architecture`, `npm run lint` e `npm test`.
