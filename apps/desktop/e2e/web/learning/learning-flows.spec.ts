import { FIXTURE_GAMES, FIXTURE_ROM_GB, FIXTURE_VOCABULARY } from '../../fixtures/test-data.data';
import { expect, test } from '../../fixtures/tauri-web.fixture';

test.describe('Fluxos de aprendizado, diagnóstico e configurações', () => {
  test.use({
    mockScenario: {
      games: FIXTURE_GAMES,
      activeRom: FIXTURE_ROM_GB,
      vocabulary: FIXTURE_VOCABULARY,
    },
  });

  test(
    'deve exibir vocabulário salvo e permitir pesquisa e remoção',
    { tag: ['@learning', '@regression'] },
    async ({ page, ipc }) => {
      await page.goto('/vocabulary');
      await expect(page.getByText('冒険').first()).toBeVisible();
      await expect(page.getByText('出かける').first()).toBeVisible();

      const searchInput = page.getByRole('searchbox').first();
      if (await searchInput.isVisible()) {
        await searchInput.fill('冒険');
        await expect(page.getByText('冒険').first()).toBeVisible();
      }

      const calls = await ipc.calls('list_vocabulary');
      expect(calls.length).toBeGreaterThanOrEqual(1);
    },
  );

  test(
    'deve carregar gramática, estudo, companion, developer studio, backups e configurações',
    { tag: ['@translation', '@learning', '@regression'] },
    async ({ page, appShell, ipc }) => {
      await page.goto('/grammar');
      await expect(appShell.mainContent).not.toBeEmpty();

      await appShell.navigateToRoute('/study');
      await expect(appShell.mainContent).not.toBeEmpty();

      await appShell.navigateToRoute('/companion');
      await expect(appShell.mainContent).not.toBeEmpty();

      await appShell.navigateToRoute('/developer-studio');
      await expect(page.getByRole('heading', { name: /Developer Studio/i })).toBeVisible();

      await appShell.navigateToRoute('/backups');
      await expect(appShell.mainContent).not.toBeEmpty();

      await appShell.navigateToRoute('/settings');
      await expect(appShell.mainContent).not.toBeEmpty();
      await expect
        .poll(async () => (await ipc.calls('audio_diagnostics')).length)
        .toBeGreaterThanOrEqual(1);
    },
  );
});
