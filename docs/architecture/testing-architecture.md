# Arquitetura de Testes do KotobaBoy

## Pirâmide de Validação

1. **Testes Unitários e de Contrato**
   - **Frontend (Vitest)**: regras puras, services, pipes, mappers e componentes Angular (`apps/desktop/src/**/*.spec.ts`).
   - **Backend (Cargo Test)**: runtime mGBA/FFI, SQLite/migrations, protocolo OCR, Lindera/JMdict e comandos Tauri (`crates/*/src`, `apps/desktop/src-tauri/src`).
   - **OCR Worker (Pytest)**: protocolo JSON/PNG e tratamento de erros em `services/ocr-worker/`.
2. **E2E Web (`apps/desktop/e2e/web/`)**
   - Executa o frontend Angular real em Chromium via Playwright com `apps/desktop/playwright.config.ts`.
   - Injeta `window.isTauri = true` e `window.__TAURI_INTERNALS__` por `page.addInitScript()` (`apps/desktop/e2e/mocks/tauri-ipc.mock.ts`).
   - Comandos desconhecidos falham explicitamente; `recognize_crop` suporta conclusão diferida para validar concorrência entre OCR, emulação e troca de ROM.
   - Cobre smoke, navegação, biblioteca, emulador/áudio/save states, OCR/concorrência, aprendizado/diagnóstico, responsividade (`1024×768` a `2560×1440`), acessibilidade (`@axe-core/playwright`) e regressão visual (`toHaveScreenshot()`).
3. **E2E Desktop Real (`apps/desktop/e2e/desktop/`)**
   - Executa o binário Windows compilado (`target/release/kotobaboy-desktop.exe`) com `apps/desktop/playwright.desktop.config.ts`.
   - Conecta ao WebView2 exclusivamente durante testes usando `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<porta>` em porta efêmera local e `WEBVIEW2_USER_DATA_FOLDER` temporário (`apps/desktop/e2e/fixtures/desktop-process.fixture.ts`).
   - Valida inicialização do Tauri, comandos Rust/mGBA reais e navegação na janela WebView2.

## Limites e Garantias

- Mocks E2E Web **nunca** entram em builds de produção e **não** substituem testes nativos Rust/mGBA nem validação manual de áudio audível.
- CDP (`--remote-debugging-port`) **nunca** é embutido no código de produção do Tauri.
- Na suíte Desktop no Windows, `WEBVIEW2_USER_DATA_FOLDER` isola o perfil do navegador, enquanto `app.path().app_data_dir()` do Tauri usa `SHGetKnownFolderPath(FOLDERID_RoamingAppData)` (documentado em `docs/testing/README.md`).
