import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e/desktop',
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  outputDir: '../../test-results/desktop',
  reporter: [
    ['list'],
    [
      'html',
      {
        open: 'never',
        outputFolder: '../../playwright-report/desktop',
      },
    ],
    [
      'junit',
      {
        outputFile: '../../test-results/desktop/junit.xml',
      },
    ],
  ],
  use: {
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 15_000,
    locale: 'pt-BR',
  },
});
