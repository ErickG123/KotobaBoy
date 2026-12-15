# Instruções do repositório KotobaBoy

## Projeto e stack real

Aplicativo desktop local-first para aprender japonês com jogos GB, GBC e GBA (Windows x64 como primeiro alvo, com portabilidade preservada).

- **Frontend (`apps/desktop`)**: Angular `^22.3.0` standalone, Signals, zoneless, TypeScript `~6.0.2` strict, SCSS, Vitest `^5.0.0`, Playwright (`@playwright/test`) e `@axe-core/playwright`.
- **Desktop / Backend (`apps/desktop/src-tauri` + `crates/`)**: Tauri `2`, Rust `1.98.1` MSVC (`edition = "2024"`), Cargo Workspace (`emulator-contracts`, `emulator-mgba-sys`, `emulator-mgba`, `emulator-runtime`, `audio-engine`, `storage`, `ocr-runtime`, `japanese-nlp`, `translation-runtime`), mGBA `0.10.5` nativo (C ABI v4 / Rust FFI) e SQLite local (schema atual `v31`).
- **OCR Worker (`services/ocr-worker`)**: Python `3.12` isolado com Manga OCR e protocolo JSON/PNG.
- **Governança e controle**: regras detalhadas em `.agents/rules/`, skills em `.agents/skills/`, workflows em `.agents/workflows/`, matriz de consolidação em `docs/consolidation/status.json` e relatórios em `docs/development/reports/`.

## Regras obrigatórias não negociáveis

1. **Angular**: organize por domínio (`core`, `shared`, `features`); componentes/páginas usam `.html` e `.scss` externos (sem template/estilos inline, `style="..."` estático ou `innerHTML`); toda `interface` de produção fica em `.model.ts`; sem `any` injustificado ou `@ts-ignore`; UI em `pt-BR`, japonês preservado, ícones sem emojis.
2. **Rust e FFI**: organize em módulos coesos (sem regra de uma struct por arquivo nem depósitos `common.rs`/`structs.rs`); menor visibilidade necessária; sem `unwrap()`/`expect()` em caminhos recuperáveis de produção; restrinja `unsafe` ao adapter FFI (`emulator-mgba-sys`/`emulator-mgba`) com invariantes documentadas.
3. **Áudio e OCR (permanente)**: não execute OCR, tradução, SQLite ou I/O na thread do mGBA; copie o framebuffer e libere o core antes de processar; associe resultados OCR à geração da sessão (`activeRomSession`); callback de áudio apenas consome PCM do buffer limitado; samples produzidos não provam reprodução audível.
4. **Testes e evidências**: preserve Vitest, Cargo Test, Pytest e Playwright Web/Desktop; nunca apresente mocks como prova nativa, nunca altere critérios de aceite silenciosamente e nunca reporte testes não executados como aprovados.
5. **Segurança e Git**: ROMs, saves e dados pessoais permanecem locais; sem CDP ou mocks em produção; mantenha `EXP-18` (plugins externos), `EXP-21B` (SNES) e `EXP-21C` (NDS) bloqueados até aprovação dos gates; preserve alterações locais e não faça `git commit` ou `git push` sem autorização.

## Tabela de leitura obrigatória (`.agents/`)

Arquivos em `.agents/rules/` e `.agents/workflows/` não são carregados automaticamente; leia os documentos aplicáveis antes de editar:

| Alteração | Documentos obrigatórios |
|---|---|
| Componente, serviço ou estilo Angular | [.agents/rules/angular.md](.agents/rules/angular.md), [.agents/skills/angular-feature/SKILL.md](.agents/skills/angular-feature/SKILL.md) |
| Crate Rust ou módulo de domínio | [.agents/rules/rust.md](.agents/rules/rust.md), [.agents/skills/rust-runtime/SKILL.md](.agents/skills/rust-runtime/SKILL.md) |
| Comando Tauri, FFI, áudio, OCR ou SQLite | [.agents/rules/runtime-and-ffi.md](.agents/rules/runtime-and-ffi.md), [.agents/rules/security-and-git.md](.agents/rules/security-and-git.md) |
| Testes unitários, E2E Web ou Desktop | [.agents/rules/testing.md](.agents/rules/testing.md), [.agents/rules/playwright.md](.agents/rules/playwright.md), [.agents/skills/playwright-e2e/SKILL.md](.agents/skills/playwright-e2e/SKILL.md) |
| Consolidação EXP/CON ou Release | [.agents/skills/release-validation/SKILL.md](.agents/skills/release-validation/SKILL.md), [.agents/workflows/quality-assurance.md](.agents/workflows/quality-assurance.md) |
| Segurança, dependências ou Git | [.agents/rules/security-and-git.md](.agents/rules/security-and-git.md) |

## Comandos reais (na raiz)

```powershell
npm run doctor
npm run check:architecture
npm run test:architecture
npm run format:check
npm run lint
npm test
npm run rust:fmt
npm run rust:clippy
npm run rust:test
npm run test:e2e:smoke
npm run test:e2e:web
npm run test:e2e:desktop
npm run build
.\scripts\qa.ps1 -Suite Security
.\scripts\check-governance.ps1
```

## Fonte de verdade complementar

- Governança de desenvolvimento: `docs/architecture/development-governance.md`.
- Organização e regras arquiteturais: `docs/architecture/code-organization.md` e `docs/architecture/testing-architecture.md`.
- Consolidação e pendências: `docs/consolidation/status.json`, `docs/development/status.md` e `docs/development/acceptance-matrix.md`.
- Controles automatizados: `apps/desktop/scripts/check-architecture.mjs`, `scripts/validate-consolidation.mjs`, `scripts/check-governance.mjs` e ESLint.
