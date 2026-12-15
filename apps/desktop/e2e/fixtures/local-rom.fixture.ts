import path from 'node:path';
import { expect, test as desktopTest } from './desktop-process.fixture';
import type { GbaRomHeader } from '../models/local-rom.model';
import { GameScenarioRunner } from '../utils/game-scenario-runner.util';
import {
  copyRomToIsolatedDir,
  inspectGbaHeader,
  isLocalRomOptInEnabled,
  registerLocalRomInIsolatedDb,
  resolveLocalRomPath,
} from '../utils/local-rom.util';

export interface LocalRomFixtures {
  localRomSession: {
    page: import('@playwright/test').Page;
    appDataDir: string;
    header: GbaRomHeader;
    copiedRomPath: string;
    runner: GameScenarioRunner;
  };
}

export const test = desktopTest.extend<LocalRomFixtures>({
  localRomSession: async ({ desktopApp }, use) => {
    const enabled = isLocalRomOptInEnabled();
    desktopTest.skip(
      !enabled,
      'Suíte local-rom é opt-in: defina KOTOBABOY_ENABLE_LOCAL_ROM_TESTS=1 para executar.',
    );

    const romPath = resolveLocalRomPath();
    if (!romPath) {
      throw new Error(
        'KOTOBABOY_ENABLE_LOCAL_ROM_TESTS=1 está ativo, mas firered.gba (ou KOTOBABOY_LOCAL_ROM_PATH) não foi encontrado.',
      );
    }

    const header = inspectGbaHeader(romPath);
    expect(header.headerChecksumValid).toBe(true);

    const { page, appDataDir } = desktopApp;
    const copiedRomPath = copyRomToIsolatedDir(romPath, path.dirname(appDataDir));
    const dbPath = path.join(appDataDir, 'kotobaboy.sqlite3');

    await expect(page.locator('aside')).toBeVisible({ timeout: 15_000 });
    registerLocalRomInIsolatedDb(dbPath, copiedRomPath, header);

    await page.reload();
    await expect(page.locator('aside')).toBeVisible({ timeout: 15_000 });
    await page.locator('aside a[href="/library"]').click();

    await expect(
      page.getByRole('heading', { name: header.fileName, exact: true }),
    ).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Jogar' }).first().click();
    await expect(page).toHaveURL(/\/emulator$/);
    await expect(page.getByLabel('Tela do jogo')).toBeVisible({ timeout: 10_000 });

    const runner = new GameScenarioRunner(page);
    await use({
      page,
      appDataDir,
      header,
      copiedRomPath,
      runner,
    });
  },
});

export { expect };
