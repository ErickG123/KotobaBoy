import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '../../fixtures/desktop-process.fixture';

test.describe('Desktop real Tauri + WebView2 CDP', () => {
  test(
    'deve iniciar o binário Tauri, conectar via CDP, validar IPC Rust e encerrar',
    { tag: ['@desktop', '@smoke'] },
    async ({ desktopApp }) => {
      const { page, appDataDir } = desktopApp;

      await expect(page.locator('aside')).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('main.main-content')).toBeVisible();

      const health = await page.evaluate(async () => {
        const internals = (
          window as unknown as {
            __TAURI_INTERNALS__?: { invoke: (cmd: string) => Promise<unknown> };
          }
        ).__TAURI_INTERNALS__;
        if (!internals) throw new Error('__TAURI_INTERNALS__ missing in desktop WebView2');
        return internals.invoke('health');
      });

      expect(health).toMatchObject({
        platform: 'windows',
        services: {
          emulator: 'ready',
        },
      });

      const isolatedDbPath = path.join(appDataDir, 'kotobaboy.sqlite3');
      expect(fs.existsSync(isolatedDbPath)).toBe(true);
    },
  );
});
