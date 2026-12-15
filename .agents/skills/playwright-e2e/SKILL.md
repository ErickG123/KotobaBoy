---
name: playwright-e2e
description: Configurar, executar, depurar e expandir testes Playwright Web e Desktop (WebView2 CDP) no KotobaBoy.
---

# Skill: Playwright E2E no KotobaBoy

## Comandos principais (na raiz)

- Smoke Web: `npm run test:e2e:smoke`
- Suíte Web completa: `npm run test:e2e:web`
- Regressão visual: `npm run test:e2e:visual`
- Atualizar baselines visuais (somente após revisão): `npm run test:e2e:visual:update`
- Suíte Desktop real (Windows + WebView2 CDP): `npm run test:e2e:desktop`
- Script PowerShell: `.\scripts\test-e2e.ps1 -Suite Web|Desktop|Smoke|Visual`

## Estrutura

- `apps/desktop/e2e/models/`: contratos `.model.ts` dos mocks e fixtures.
- `apps/desktop/e2e/mocks/tauri-ipc.mock.ts`: mock estrito de `window.isTauri` + `__TAURI_INTERNALS__` + suporte a OCR diferido e erros injetados.
- `apps/desktop/e2e/fixtures/tauri-web.fixture.ts`: fixture Web com verificação automática de `pageerror` e `console.error`.
- `apps/desktop/e2e/fixtures/desktop-process.fixture.ts`: fixture Desktop que lança `kotobaboy-desktop.exe` com `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<porta>` e perfil WebView2 isolado.
- `apps/desktop/e2e/pages/`: Page Objects (`app-shell.page.ts`, `library.page.ts`, `emulator.page.ts`, `settings.page.ts`).

## Diagnóstico

- Relatórios HTML: `npm run test:e2e:report` e `npm run test:e2e:report:desktop`.
- Traces/vídeos/screenshots de falhas Web ficam em `test-results/web/`.
