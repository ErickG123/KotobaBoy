import { APP_ROUTES } from '../../constants/routes.constant';
import { FIXTURE_GAMES, FIXTURE_ROM_GB } from '../../fixtures/test-data.data';
import { expect, test } from '../../fixtures/tauri-web.fixture';

test.describe('Navegação principal', () => {
  test.use({
    mockScenario: {
      games: FIXTURE_GAMES,
      activeRom: FIXTURE_ROM_GB,
    },
  });

  test(
    'deve navegar por todas as rotas da barra lateral mantendo o estado ativo e sem erros',
    { tag: ['@navigation', '@regression'] },
    async ({ page, appShell }) => {
      await page.goto('/home');

      const sidebarRoutes = APP_ROUTES.filter((route) => route.inSidebar);
      for (const route of sidebarRoutes) {
        await appShell.navigateToRoute(route.path);
        await expect(page).toHaveURL(new RegExp(`${route.path}$`));
        await expect(appShell.mainContent).toBeVisible();
        await expect(appShell.mainContent).not.toBeEmpty();
      }
    },
  );

  test(
    'deve preservar a sessão ativa do emulador ao navegar para outras páginas e retornar',
    { tag: ['@navigation', '@emulator'] },
    async ({ page, appShell, emulatorPage, ipc }) => {
      await emulatorPage.goto();
      await ipc.setNextSelectRom(FIXTURE_ROM_GB);
      await emulatorPage.openRomButton.click();

      await expect(emulatorPage.viewport).toBeVisible();
      await expect(emulatorPage.pauseButton).toBeVisible();

      await appShell.navigateToRoute('/library');
      await expect(page).toHaveURL(/\/library$/);

      await appShell.navigateToRoute('/emulator');
      await expect(page).toHaveURL(/\/emulator$/);
      await expect(emulatorPage.pauseButton).toBeVisible();
    },
  );

  test(
    'deve recolher e expandir grupos da sidebar V2 persistindo o estado',
    { tag: ['@navigation', '@regression'] },
    async ({ page }) => {
      await page.goto('/home');
      const labsToggle = page.getByRole('button', { name: /LABORATÓRIOS/i });
      await expect(labsToggle).toHaveAttribute('aria-expanded', 'true');

      await labsToggle.click();
      await expect(labsToggle).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('aside a[href="/ocr-lab"]')).toBeHidden();

      await page.reload();
      await expect(page.getByRole('button', { name: /LABORATÓRIOS/i })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    },
  );
});
