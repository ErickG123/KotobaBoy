# Regras de Playwright E2E

- Interfaces TypeScript de testes ficam em `apps/desktop/e2e/models/*.model.ts`.
- Mocks de IPC Tauri (`apps/desktop/e2e/mocks/tauri-ipc.mock.ts`) devem ser estritos: comandos desconhecidos devem falhar explicitamente.
- Priorize seletores semânticos (`getByRole`, `getByLabel`, `getByText`, `getByPlaceholder`) e use `data-testid` apenas quando não houver identidade semântica estável.
- Não utilize esperas fixas (`page.waitForTimeout`) nem `networkidle` genérico; use web-first assertions (`toBeVisible`, `toHaveText`, `expect.poll`).
- Não use `test.only` nem retries excessivos para mascarar testes instáveis.
- Nunca exponha mocks ou flags de debugging CDP em builds de produção; `--remote-debugging-port` só pode ser injetado via variável de ambiente em processos de teste isolados.
- Testes com ROMs locais comerciais (`e2e/desktop/local-rom/`) são estritamente opt-in (`KOTOBABOY_ENABLE_LOCAL_ROM_TESTS=1`), usam cópia isolada da ROM (sem `.sav` ao lado da original) e nunca devem ser executados automaticamente no CI público.
- Não atualize snapshots visuais (`--update-snapshots`) automaticamente após falhas sem revisar as diferenças.
