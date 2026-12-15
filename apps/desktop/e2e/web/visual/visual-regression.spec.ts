import { FIXTURE_GAMES, FIXTURE_ROM_GB } from '../../fixtures/test-data.data';
import { expect, test } from '../../fixtures/tauri-web.fixture';

test.describe('Regressão visual', () => {
  test.use({
    viewport: { width: 1280, height: 720 },
  });

  test(
    'biblioteca vazia deve corresponder ao baseline visual',
    { tag: ['@visual'] },
    async ({ page, libraryPage }) => {
      await libraryPage.goto();
      await expect(libraryPage.importRomButton).toBeVisible();
      await expect(page).toHaveScreenshot('library-empty.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.02,
      });
    },
  );
});

test.describe('Regressão visual — Biblioteca preenchida e Emulador', () => {
  test.use({
    viewport: { width: 1280, height: 720 },
    mockScenario: {
      games: FIXTURE_GAMES,
      activeRom: FIXTURE_ROM_GB,
    },
  });

  test(
    'biblioteca preenchida e emulador pausado devem corresponder aos baselines',
    { tag: ['@visual'] },
    async ({ page, libraryPage, emulatorPage, ipc }) => {
      await libraryPage.goto();
      await expect(
        page.getByRole('heading', { name: 'kotobaboy-homebrew.gb', exact: true }),
      ).toBeVisible();
      await expect(page).toHaveScreenshot('library-populated.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.02,
      });

      await emulatorPage.goto();
      await ipc.setNextSelectRom(FIXTURE_ROM_GB);
      await emulatorPage.openRomButton.click();
      await expect(emulatorPage.viewport).toBeVisible();
      await emulatorPage.pauseButton.click();
      await expect(emulatorPage.resumeButton).toBeVisible();
      await expect(page).toHaveScreenshot('emulator-paused.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.02,
      });
    },
  );
});
