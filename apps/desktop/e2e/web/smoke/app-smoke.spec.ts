import { test as baseTest } from '@playwright/test';
import { expect, test } from '../../fixtures/tauri-web.fixture';
import { FIXTURE_GAMES, FIXTURE_VOCABULARY } from '../../fixtures/test-data.data';

test.describe('Smoke da aplicação desktop (Web E2E)', () => {
  test.use({
    mockScenario: {
      games: FIXTURE_GAMES,
      vocabulary: FIXTURE_VOCABULARY,
    },
  });

  test(
    'deve inicializar o shell, sidebar, status do backend e página inicial sem erros',
    { tag: ['@smoke'] },
    async ({ page, appShell, ipc }) => {
      await page.goto('/home');

      await expect(appShell.sidebar).toBeVisible();
      await expect(appShell.mainContent).toBeVisible();
      await expect(appShell.navLink('Início')).toBeVisible();
      await expect(appShell.navLink('Biblioteca')).toBeVisible();
      await expect(appShell.navLink('Emulador')).toBeVisible();

      const healthCalls = await ipc.calls('health');
      expect(healthCalls.length).toBeGreaterThanOrEqual(1);
    },
  );
});

baseTest.describe('Fallback de navegador sem Tauri', () => {
  baseTest(
    'deve redirecionar rota desktop para /companion-mobile quando não há runtime Tauri',
    { tag: ['@smoke'] },
    async ({ page }) => {
      await page.goto('/home');
      await expect(page).toHaveURL(/\/companion-mobile/);
    },
  );
});
