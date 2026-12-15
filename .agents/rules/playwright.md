# Regras de Playwright E2E

- Interfaces TypeScript de testes ficam em `apps/desktop/e2e/models/*.model.ts`.
- Mocks de IPC Tauri (`apps/desktop/e2e/mocks/tauri-ipc.mock.ts`) devem ser estritos: comandos desconhecidos devem falhar explicitamente.
- Priorize seletores semânticos (`getByRole`, `getByLabel`, `getByText`, `getByPlaceholder`) e use `data-testid` apenas quando não houver identidade semântica estável.
- Não utilize esperas fixas (`page.waitForTimeout`) nem `networkidle` genérico; use web-first assertions (`toBeVisible`, `toHaveText`, `expect.poll`).
- Não use `test.only` nem retries excessivos para mascarar testes instáveis.
- Nunca exponha mocks ou flags de debugging CDP em builds de produção; `--remote-debugging-port` só pode ser injetado via variável de ambiente em processos de teste isolados.
- Não atualize snapshots visuais (`--update-snapshots`) automaticamente após falhas sem revisar as diferenças.
