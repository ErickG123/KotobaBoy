# Guia de Testes E2E (Playwright)

## Pré-requisitos

- Node `24.18.0` / `npm@11.5.2` (ou `./scripts/resolve-toolchain.ps1`).
- Chromium do Playwright instalado via `npm run test:e2e:install`.
- Para a suíte Desktop (`test:e2e:desktop`): binário compilado via `npm run build` (`target/release/kotobaboy-desktop.exe`) e WebView2 Runtime no Windows.

## Comandos principais

```powershell
# Instalar Chromium do Playwright (apenas uma vez por máquina)
npm run test:e2e:install

# Suíte rápida de smoke (Web)
npm run test:e2e:smoke

# Suíte Web completa (funcional, responsividade, acessibilidade e visual)
npm run test:e2e:web

# Apenas regressão visual / atualização controlada de snapshots
npm run test:e2e:visual
npm run test:e2e:visual:update

# Suíte Desktop real via WebView2 CDP
npm run test:e2e:desktop

# Via script PowerShell unificado
.\scripts\test-e2e.ps1 -Suite Web
.\scripts\test-e2e.ps1 -Suite Desktop

# Abrir relatórios HTML
npm run test:e2e:report
npm run test:e2e:report:desktop
```

## Relatórios e artefatos

- Relatório HTML Web: `playwright-report/web/`
- JUnit XML Web: `test-results/web/junit.xml`
- Relatório HTML Desktop: `playwright-report/desktop/`
- JUnit XML Desktop: `test-results/desktop/junit.xml`
- Traces, vídeos e screenshots de falhas ficam em `test-results/` (ignorados pelo Git).
- Baselines visuais aprovados ficam em `apps/desktop/e2e/web/visual/visual-regression.spec.ts-snapshots/`.

## Isolamento e limitações conhecidas do modo Desktop CDP

- Trace e vídeo do Playwright ficam desativados em conexões `connectOverCDP` no WebView2 (`playwright.desktop.config.ts`); screenshots em falha continuam habilitados.
- `desktop-process.fixture.ts` isola tanto o perfil do navegador (`WEBVIEW2_USER_DATA_FOLDER`) quanto o banco SQLite/saves/capturas (`KOTOBABOY_APP_DATA_DIR` e `KOTOBABOY_APP_CACHE_DIR` em diretório temporário exclusivo por execução).
- Saída audível de áudio e gamepads físicos continuam exigindo validação nativa/manual complementar.
