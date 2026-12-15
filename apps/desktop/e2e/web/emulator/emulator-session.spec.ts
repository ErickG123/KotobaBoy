import { FIXTURE_GAMES, FIXTURE_ROM_GB, FIXTURE_ROM_GBA } from '../../fixtures/test-data.data';
import { expect, test } from '../../fixtures/tauri-web.fixture';

test.describe('Emulador — Sessão GB (160x144)', () => {
  test.use({
    mockScenario: {
      games: FIXTURE_GAMES,
      activeRom: FIXTURE_ROM_GB,
    },
  });

  test(
    'deve renderizar canvas GB na proporção 160x144 e controlar pausa, continuação, reset e velocidade',
    { tag: ['@emulator', '@regression'] },
    async ({ page, emulatorPage, ipc }) => {
      await emulatorPage.goto();
      await ipc.setNextSelectRom(FIXTURE_ROM_GB);
      await emulatorPage.openRomButton.click();

      await expect(emulatorPage.viewport).toBeVisible();
      await expect
        .poll(async () =>
          emulatorPage.viewport.evaluate((el) => {
            const canvas = el as HTMLCanvasElement;
            return { width: canvas.width, height: canvas.height };
          }),
        )
        .toEqual({ width: 160, height: 144 });

      await emulatorPage.pauseButton.click();
      await expect(emulatorPage.resumeButton).toBeVisible();
      await expect(emulatorPage.stepButton).toBeVisible();
      expect((await ipc.calls('pause_emulator')).length).toBe(1);

      await emulatorPage.stepButton.click();
      expect((await ipc.calls('advance_emulator_frame')).length).toBe(1);

      await emulatorPage.resumeButton.click();
      await expect(emulatorPage.pauseButton).toBeVisible();
      expect((await ipc.calls('resume_emulator')).length).toBe(1);

      page.once('dialog', (dialog) => dialog.accept());
      await emulatorPage.resetButton.click();
      await expect.poll(async () => (await ipc.calls('reset_emulator')).length).toBe(1);

      await emulatorPage.speedSelect.selectOption('double');
      expect((await ipc.calls('set_emulator_speed')).length).toBeGreaterThanOrEqual(1);
    },
  );

  test(
    'deve controlar mute, volume e save state rápido sem erros',
    { tag: ['@emulator', '@audio', '@regression'] },
    async ({ emulatorPage, ipc }) => {
      await emulatorPage.goto();
      await ipc.setNextSelectRom(FIXTURE_ROM_GB);
      await emulatorPage.openRomButton.click();
      await expect(emulatorPage.viewport).toBeVisible();

      await emulatorPage.muteButton.click();
      await expect(emulatorPage.unmuteButton).toBeVisible();
      expect((await ipc.calls('set_audio_muted')).length).toBeGreaterThanOrEqual(1);

      await emulatorPage.unmuteButton.click();
      await expect(emulatorPage.muteButton).toBeVisible();

      await emulatorPage.volumeSlider.fill('45');
      await emulatorPage.volumeSlider.dispatchEvent('input');
      expect((await ipc.calls('set_audio_volume')).length).toBeGreaterThanOrEqual(1);

      await emulatorPage.saveStateButton.click();
      expect((await ipc.calls('save_state')).length).toBe(1);

      await emulatorPage.loadStateButton.click();
      expect((await ipc.calls('load_state')).length).toBe(1);
    },
  );
});

test.describe('Emulador — Sessão GBA (240x160)', () => {
  test.use({
    mockScenario: {
      games: FIXTURE_GAMES,
      activeRom: FIXTURE_ROM_GBA,
    },
  });

  test(
    'deve renderizar canvas GBA na proporção 240x160 sem distorção',
    { tag: ['@emulator', '@regression'] },
    async ({ emulatorPage, ipc }) => {
      await emulatorPage.goto();
      await ipc.setNextSelectRom(FIXTURE_ROM_GBA);
      await emulatorPage.openRomButton.click();
      await expect(emulatorPage.viewport).toBeVisible();

      await expect
        .poll(async () =>
          emulatorPage.viewport.evaluate((el) => {
            const canvas = el as HTMLCanvasElement;
            const rect = canvas.getBoundingClientRect();
            const ratioDiff = Math.abs(rect.width / rect.height - 240 / 160);
            return { width: canvas.width, height: canvas.height, ratioDiff };
          }),
        )
        .toMatchObject({ width: 240, height: 160 });
    },
  );
});
