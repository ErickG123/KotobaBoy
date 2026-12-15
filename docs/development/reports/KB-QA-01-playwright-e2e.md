# Relatório KB-QA-01 — Infraestrutura Playwright E2E (Web e Desktop)

Data: 2026-12-15

## 1. Diagnóstico inicial

- Não havia infraestrutura Playwright configurada em `apps/desktop/` nem diretório `.agents/`.
- O projeto contava com Vitest (`apps/desktop`), `check-architecture.mjs`, ESLint, Cargo Test/Clippy/rustfmt e testes Python no worker OCR, mas não possuía validação automatizada de navegador nem automação da janela WebView2 real do aplicativo Tauri.
- Auditoria do `TauriBridgeService` e `desktopOnlyGuard` confirmou que `@tauri-apps/api/core::isTauri()` verifica `window.isTauri` além de `window.__TAURI_INTERNALS__`.

## 2. Implementação

### Dependências instaladas (`apps/desktop/package.json` / `package-lock.json`)
- `@playwright/test`
- `@axe-core/playwright`
- Navegador Chromium instalado localmente via `npm run test:e2e:install`.

### Configurações e scripts
- [apps/desktop/playwright.config.ts](../../../apps/desktop/playwright.config.ts) (E2E Web, HTML report em `playwright-report/web`, JUnit em `test-results/web/junit.xml`, `webServer` em `http://127.0.0.1:4200`).
- [apps/desktop/playwright.desktop.config.ts](../../../apps/desktop/playwright.desktop.config.ts) (E2E Desktop via WebView2 CDP, `workers: 1`, HTML report em `playwright-report/desktop`, JUnit em `test-results/desktop/junit.xml`).
- Scripts `start:e2e`, `test:e2e*` em [apps/desktop/package.json](../../../apps/desktop/package.json) e [package.json](../../../package.json).
- Script PowerShell [scripts/test-e2e.ps1](../../../scripts/test-e2e.ps1) (`-Suite Web|Desktop|Smoke|Visual`).
- Job `e2e-web` adicionado ao workflow [.github/workflows/windows.yml](../../../.github/workflows/windows.yml) com upload de relatórios e evidências mesmo em caso de falha (`if: always()`).
- `.gitignore` atualizado para ignorar `playwright-report/` e `test-results/`.

### Infraestrutura de testes (`apps/desktop/e2e/`)
- **Modelos**: `e2e/models/tauri-mock.model.ts`
- **Constantes**: `e2e/constants/routes.constant.ts`
- **Mock estrito Tauri IPC**: `e2e/mocks/tauri-ipc.mock.ts` (rejeita comandos desconhecidos, gera pacotes de frame binários com cabeçalho de 28 bytes para GB `160×144` e GBA `240×160`, suporta conclusão diferida de `recognize_crop` e injeção de erros).
- **Fixtures**:
  - `e2e/fixtures/tauri-web.fixture.ts` (verifica `pageerror` e `console.error` inesperados automaticamente).
  - `e2e/fixtures/desktop-process.fixture.ts` (porta efêmera, `WEBVIEW2_USER_DATA_FOLDER` isolado, `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<porta>`, conexão `chromium.connectOverCDP()` e encerramento controlado do processo de teste).
  - `e2e/fixtures/test-data.data.ts`.
- **Page Objects**: `app-shell.page.ts`, `library.page.ts`, `emulator.page.ts`, `settings.page.ts`.

### Governança e documentação
- Regras e skill em `.agents/rules/testing.md`, `.agents/rules/playwright.md`, `.agents/skills/playwright-e2e/SKILL.md`, `.agents/workflows/quality-assurance.md`.
- Atualizações em `AGENTS.md`, `README.md`, `docs/architecture/testing-architecture.md`, `docs/testing/README.md` e `docs/testing/test-coverage-matrix.md`.

## 3. Resultados medidos

| Suíte | Total | Aprovados | Falhas | Ignorados | Observação |
|---|---|---|---|---|---|
| Playwright Web (`npm run test:e2e:web`) | 29 | 29 | 0 | 0 | Inclui `@smoke`, `@navigation`, `@library`, `@emulator`, `@audio`, `@ocr`, `@learning`, `@responsive`, `@accessibility`, `@visual` |
| Playwright Desktop (`npm run test:e2e:desktop`) | 2 | 2 | 0 | 0 | Execução real de `kotobaboy-desktop.exe` via WebView2 CDP |
| Vitest (`npm test`) | 238 | 238 | 0 | 0 | 66 arquivos de teste |
| ESLint (`npm run lint`) | — | PASS | 0 | 0 | Todos os arquivos passaram |
| Arquitetura (`check:architecture` + `test:architecture`) | 9 | 9 | 0 | 0 | 239 arquivos TypeScript verificados |

## 4. Limitações e pendências registradas

1. **Isolamento de `app_data_dir` no Windows (E2E Desktop)**: `WEBVIEW2_USER_DATA_FOLDER` isola o perfil WebView2 por execução, mas `tauri::path::PathResolver::app_data_dir()` consulta a API `SHGetKnownFolderPath(FOLDERID_RoamingAppData)` e não a variável `%APPDATA%`. Por segurança, a suíte Desktop atual executa apenas leituras/navegação não destrutivas; um override explícito para diretório de dados em testes permitirá expandir testes de persistência SQLite e save states no desktop.
2. **Traces/vídeo em CDP**: `playwright.desktop.config.ts` desativa `trace` e `video` devido às limitações de `connectOverCDP` no WebView2; screenshots de falha permanecem ativos.
3. **Achados de acessibilidade (`serious`)**: `@axe-core/playwright` confirmou 0 violações `critical` nas rotas auditadas, mas registrou achados `serious` de `color-contrast` (ex.: `4.01` vs `4.5:1` em `.cart-label`/`.row-date`) e `label-content-name-mismatch` anexados em `axe-serious-findings.json` para correção incremental no UI.
4. **Áudio audível, gamepad físico e OCR real na UI**: continuam exigindo validação nativa/manual complementar conforme `docs/testing/test-coverage-matrix.md`.

## 5. Status final

- **CONCLUÍDO** para a infraestrutura Playwright Web + prova de conceito e suíte inicial Playwright Desktop (WebView2 CDP) + CI `e2e-web` + documentação e governança.
