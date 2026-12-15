import { expect, test } from '../../fixtures/desktop-process.fixture';

test.describe('Desktop real — Integração Rust, mGBA e navegação', () => {
  test(
    'deve consultar capacidades nativas do mGBA, diagnósticos de áudio e navegar pela UI real',
    { tag: ['@desktop', '@integration'] },
    async ({ desktopApp }) => {
      const { page } = desktopApp;

      await expect(page.locator('aside')).toBeVisible({ timeout: 15_000 });

      const status = await page.evaluate(async () => {
        const internals = (
          window as unknown as {
            __TAURI_INTERNALS__?: { invoke: (cmd: string) => Promise<unknown> };
          }
        ).__TAURI_INTERNALS__;
        if (!internals) throw new Error('__TAURI_INTERNALS__ missing');
        return internals.invoke('emulator_status');
      });

      expect(status).toMatchObject({
        capabilities: {
          gb: true,
          gbc: true,
          gba: true,
          saveStates: 'ready',
          memoryDomains: 'ready',
        },
      });

      await page.locator('aside a[href="/developer-studio"]').click();
      await expect(page.getByRole('heading', { name: /Developer Studio/i })).toBeVisible();

      await page.locator('aside a[href="/settings"]').click();
      await expect(page.locator('main.main-content')).not.toBeEmpty();

      const persistenceCheck = await page.evaluate(async () => {
        const internals = (
          window as unknown as {
            __TAURI_INTERNALS__?: {
              invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        if (!internals) throw new Error('__TAURI_INTERNALS__ missing');
        await internals.invoke('create_learner_profile', {
          profile: {
            id: 'learner-e2e-desktop',
            name: 'Perfil E2E Desktop',
            createdAt: Math.floor(Date.now() / 1000),
          },
        });
        return internals.invoke('list_learner_profiles');
      });

      expect(Array.isArray(persistenceCheck)).toBe(true);
      expect(persistenceCheck).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            name: 'Perfil E2E Desktop',
          }),
        ]),
      );

      const audioAndBackup = await page.evaluate(async () => {
        const internals = (
          window as unknown as {
            __TAURI_INTERNALS__?: {
              invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        if (!internals) throw new Error('__TAURI_INTERNALS__ missing');
        const audio = await internals.invoke('audio_diagnostics');
        const ocr = await internals.invoke('ocr_status');
        return { audio, ocr };
      });

      expect(audioAndBackup.audio).toMatchObject({
        sampleRateHz: 96_000,
        channels: 2,
      });
      expect(typeof audioAndBackup.ocr).toBe('boolean');
    },
  );
});
