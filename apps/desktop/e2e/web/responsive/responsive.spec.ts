import { RESPONSIVE_VIEWPORTS } from '../../constants/routes.constant';
import { FIXTURE_GAMES, FIXTURE_ROM_GB } from '../../fixtures/test-data.data';
import { expect, test } from '../../fixtures/tauri-web.fixture';

test.describe('Responsividade desktop', () => {
  test.use({
    mockScenario: {
      games: FIXTURE_GAMES,
      activeRom: FIXTURE_ROM_GB,
    },
  });

  for (const viewport of RESPONSIVE_VIEWPORTS) {
    test(
      `deve renderizar sem overflow horizontal global em ${viewport.name}`,
      { tag: ['@responsive'] },
      async ({ page, emulatorPage, ipc }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });

        for (const path of ['/home', '/library', '/emulator', '/settings']) {
          await page.goto(path);
          if (path === '/emulator') {
            await ipc.setNextSelectRom(FIXTURE_ROM_GB);
            await emulatorPage.openRomButton.click();
            await expect(emulatorPage.viewport).toBeVisible();
          }

          const hasHorizontalOverflow = await page.evaluate(() => {
            return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
          });
          expect(
            hasHorizontalOverflow,
            `Overflow horizontal inesperado em ${path} (${viewport.width}x${viewport.height})`,
          ).toBe(false);
        }
      },
    );
  }
});
