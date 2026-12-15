# Relatório KB-AUX-AGENTS-01 — Auditoria de Governança, AGENTS.md e `.agents/`

Data: 2026-12-15

## 1. Inventário anterior

- `AGENTS.md` (raiz): continha regras gerais, mas sem tabela de leitura obrigatória para `.agents/`, sem `AGENTS.md` locais nos subdiretórios e sem referência ao schema SQLite atual (`v31`) ou ao controle `docs/consolidation/`.
- `.github/copilot-instructions.md`: apontava corretamente para `AGENTS.md` e `docs/architecture/code-organization.md`.
- `.agents/`: possuía apenas regras e skill de Playwright/testes (`rules/testing.md`, `rules/playwright.md`, `skills/playwright-e2e/SKILL.md`, `workflows/quality-assurance.md`), sem regras separadas para Angular, Rust, Runtime/FFI e Segurança.
- Não havia validador automatizado de integridade documental para links, frontmatter de skills e scripts citados em `AGENTS.md`.

## 2. Alterações implementadas

- **Raiz e escopos locais**:
  - Atualizado [AGENTS.md](../../AGENTS.md) com versões reais dos manifests (`Angular ^22.3.0`, `TypeScript ~6.0.2`, `Vitest ^5.0.0`, `Rust 1.98.1` edition `2024`, `mGBA 0.10.5`, `Python 3.12`, `SQLite schema v31`), regras não negociáveis, tabela de seleção obrigatória e comandos verificados.
  - Criados `AGENTS.md` locais (somente ponteiros, sem duplicação) em `apps/desktop/AGENTS.md`, `apps/desktop/src-tauri/AGENTS.md` e `crates/AGENTS.md`.
- **`.agents/` consolidado**:
  - `.agents/README.md`: documenta hierarquia e descoberta explícita.
  - `.agents/rules/`: `angular.md`, `rust.md`, `runtime-and-ffi.md`, `security-and-git.md`, além de `testing.md` e `playwright.md`.
  - `.agents/skills/`: `angular-feature/SKILL.md`, `rust-runtime/SKILL.md`, `release-validation/SKILL.md` e `playwright-e2e/SKILL.md` (todos com frontmatter YAML `name` e `description`).
  - `.agents/workflows/`: `feature-implementation.md`, `bugfix.md` e `quality-assurance.md`.
- **Validação automatizada e documentação**:
  - Criados `scripts/check-governance.mjs` e `scripts/check-governance.ps1`, integrados ao `scripts/qa.ps1 -Suite Security`.
  - Criado [docs/architecture/development-governance.md](../architecture/development-governance.md).

## 3. Matriz de enforcement

| Domínio | Regra | Mecanismo | Status |
|---|---|---|---|
| Angular/TS | HTML/SCSS externos, `.model.ts`, camadas e ciclos | `check-architecture.mjs` + `ng lint` | AUTOMATED |
| Rust | Formatação, Clippy (`-D warnings`), workspace test | `rust:fmt` + `rust:clippy` + `rust:test` | AUTOMATED |
| E2E Web & Desktop | Mocks estritos, `pageerror`, WebView2 CDP | Playwright Web (29) + Desktop (2) | AUTOMATED |
| Governança e Consolidação | Links, skills frontmatter, scripts `AGENTS.md`, `status.json` | `scripts/check-governance.ps1` | AUTOMATED |
| Áudio audível, gamepad físico e revisão humana | Validação em hardware/dispositivo | `docs/qa/` + `status.json` | MANUAL_REQUIRED |

## 4. Evidências executadas

- `.\scripts\check-governance.ps1`: **PASS** (`15 governance docs, 4 skills verified` + `31 consolidation items`).
- `.\scripts\qa.ps1 -Suite Security`: **PASS** (governança + consolidação + `check:architecture` 239 arquivos TS + `ng lint`).

## 5. Status final

- **CONCLUÍDO** para auditoria, consolidação de `AGENTS.md`/`.agents/`, criação de escopos locais, documentação e validador automatizado de governança.
