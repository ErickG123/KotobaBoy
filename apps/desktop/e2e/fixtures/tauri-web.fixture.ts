import { test as base, expect } from '@playwright/test';
import { installTauriMock } from '../mocks/tauri-ipc.mock';
import type {
  IpcCallRecord,
  KotobaBoyE2eBridge,
  OcrResultMock,
  RomIdentityMock,
  TauriMockScenario,
} from '../models/tauri-mock.model';
import { AppShellPage } from '../pages/app-shell.page';
import { EmulatorPage } from '../pages/emulator.page';
import { LibraryPage } from '../pages/library.page';
import { SettingsPage } from '../pages/settings.page';

export interface TauriWebFixtures {
  mockScenario: TauriMockScenario;
  appShell: AppShellPage;
  libraryPage: LibraryPage;
  emulatorPage: EmulatorPage;
  settingsPage: SettingsPage;
  expectNoRuntimeErrors: { setAllowedPattern: (pattern: RegExp | null) => void };
  ipc: {
    calls: (cmd?: string) => Promise<IpcCallRecord[]>;
    resolvePendingOcr: (result?: OcrResultMock) => Promise<boolean>;
    rejectPendingOcr: (message: string) => Promise<boolean>;
    pendingOcrCount: () => Promise<number>;
    setNextSelectRom: (rom: RomIdentityMock | null) => Promise<void>;
    setCommandError: (cmd: string, message: string | null) => Promise<void>;
  };
}

export const test = base.extend<TauriWebFixtures>({
  mockScenario: async ({}, use) => {
    await use({});
  },

  expectNoRuntimeErrors: [
    async ({ page }, use) => {
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];
      let allowedPattern: RegExp | null = null;

      page.on('pageerror', (error) => {
        pageErrors.push(error.message);
      });
      page.on('console', (message) => {
        if (message.type() === 'error') {
          consoleErrors.push(message.text());
        }
      });

      await use({
        setAllowedPattern: (pattern: RegExp | null) => {
          allowedPattern = pattern;
        },
      });

      const unexpectedPageErrors = allowedPattern
        ? pageErrors.filter((err) => !allowedPattern?.test(err))
        : pageErrors;
      const unexpectedConsoleErrors = allowedPattern
        ? consoleErrors.filter((err) => !allowedPattern?.test(err))
        : consoleErrors;

      expect(
        unexpectedPageErrors,
        `Unexpected pageerror: ${unexpectedPageErrors.join('; ')}`,
      ).toEqual([]);
      expect(
        unexpectedConsoleErrors,
        `Unexpected console.error: ${unexpectedConsoleErrors.join('; ')}`,
      ).toEqual([]);
    },
    { auto: true },
  ],

  page: async ({ page, mockScenario }, use) => {
    await installTauriMock(page, mockScenario);
    await use(page);
  },

  appShell: async ({ page }, use) => {
    await use(new AppShellPage(page));
  },

  libraryPage: async ({ page }, use) => {
    await use(new LibraryPage(page));
  },

  emulatorPage: async ({ page }, use) => {
    await use(new EmulatorPage(page));
  },

  settingsPage: async ({ page }, use) => {
    await use(new SettingsPage(page));
  },

  ipc: async ({ page }, use) => {
    await use({
      calls: async (cmd?: string) => {
        const all = await page.evaluate(() => {
          const win = window as unknown as { __KOTOBABOY_E2E_MOCK__?: KotobaBoyE2eBridge };
          if (!win.__KOTOBABOY_E2E_MOCK__) {
            throw new Error('KotobaBoy E2E bridge is not installed on window');
          }
          return win.__KOTOBABOY_E2E_MOCK__.calls;
        });
        return cmd ? all.filter((entry) => entry.cmd === cmd) : all;
      },
      resolvePendingOcr: (result?: OcrResultMock) =>
        page.evaluate((r) => {
          const win = window as unknown as { __KOTOBABOY_E2E_MOCK__?: KotobaBoyE2eBridge };
          return win.__KOTOBABOY_E2E_MOCK__?.resolvePendingOcr(r) ?? false;
        }, result),
      rejectPendingOcr: (message: string) =>
        page.evaluate((msg) => {
          const win = window as unknown as { __KOTOBABOY_E2E_MOCK__?: KotobaBoyE2eBridge };
          return win.__KOTOBABOY_E2E_MOCK__?.rejectPendingOcr(msg) ?? false;
        }, message),
      pendingOcrCount: () =>
        page.evaluate(() => {
          const win = window as unknown as { __KOTOBABOY_E2E_MOCK__?: KotobaBoyE2eBridge };
          return win.__KOTOBABOY_E2E_MOCK__?.pendingOcrCount() ?? 0;
        }),
      setNextSelectRom: (rom: RomIdentityMock | null) =>
        page.evaluate((value) => {
          const win = window as unknown as { __KOTOBABOY_E2E_MOCK__?: KotobaBoyE2eBridge };
          win.__KOTOBABOY_E2E_MOCK__?.setNextSelectRom(value);
        }, rom),
      setCommandError: (cmd: string, message: string | null) =>
        page.evaluate(
          ({ c, m }) => {
            const win = window as unknown as { __KOTOBABOY_E2E_MOCK__?: KotobaBoyE2eBridge };
            win.__KOTOBABOY_E2E_MOCK__?.setCommandError(c, m);
          },
          { c: cmd, m: message },
        ),
    });
  },
});

export { expect };
