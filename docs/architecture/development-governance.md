# Governança de Desenvolvimento do KotobaBoy

## Hierarquia e descoberta de instruções

1. **Raiz ([AGENTS.md](../../AGENTS.md))**: ponto de entrada único carregado automaticamente, contendo stack/versões reais, regras não negociáveis, comandos e tabela de leitura obrigatória.
2. **Escopos locais**: `apps/desktop/AGENTS.md`, `apps/desktop/src-tauri/AGENTS.md` e `crates/AGENTS.md` reforçam os ponteiros do domínio sem duplicar regras.
3. **Regras detalhadas (`.agents/rules/`)**: carregadas sob demanda conforme a tabela de seleção do `AGENTS.md`:
   - `angular.md`: feature-based, HTML/SCSS externos, `.model.ts`, naming, helpers (`KB-REF-01`), Signals/zoneless, Design System.
   - `rust.md`: Cargo Workspace, módulos coesos, visibilidade mínima, ownership, erros tipados.
   - `runtime-and-ffi.md`: isolamento FFI (`unsafe`), proteção do loop mGBA, áudio CPAL/ring buffer, OCR assíncrono, Tauri IPC e SQLite schema v31+.
   - `security-and-git.md`: privacidade, capabilities/CSP, bloqueios `EXP-18`/`EXP-21B`/`EXP-21C`, lockfiles e política Git.
   - `testing.md` e `playwright.md`: pirâmide Vitest / Cargo Test / Pytest / Playwright Web & Desktop, seletores, mocks estritos e isolamento.
4. **Skills (`.agents/skills/*/SKILL.md`)**: `angular-feature`, `rust-runtime`, `playwright-e2e`, `release-validation`.
5. **Workflows (`.agents/workflows/`)**: `feature-implementation.md`, `bugfix.md`, `quality-assurance.md`.

## Enforcement automatizado

| Regra | Validador |
|---|---|
| HTML/SCSS externos, `.model.ts`, camadas e ciclos TS | `npm run check:architecture` (`apps/desktop/scripts/check-architecture.mjs`) + `npm run test:architecture` |
| TypeScript strict e lint Angular/Playwright | `npm run lint` (`ng lint`) + `npm run format:check` |
| Formatação e qualidade Rust | `npm run rust:fmt` + `npm run rust:clippy` |
| Governança, links, skills e scripts documentados | `.\scripts\check-governance.ps1` (`scripts/check-governance.mjs` + `scripts/validate-consolidation.mjs`) |

## Manutenção

- Ao criar uma regra nova, adicione-a ao arquivo de domínio correspondente em `.agents/rules/` e referencie-a na tabela do `AGENTS.md` raiz (sem duplicar texto).
- Ao adicionar uma skill, inclua frontmatter YAML (`name`, `description`) e valide com `.\scripts\check-governance.ps1`.
