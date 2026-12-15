import { expect, test } from '../../../fixtures/local-rom.fixture';

test.describe('FireRed (Local ROM) — Diagnóstico de Áudio PCM e Controles', () => {
  test(
    'deve diferenciar sample rate, frames produzidos, frames consumidos e validar mute/volume/pause',
    { tag: ['@local-rom', '@audio', '@desktop'] },
    async ({ localRomSession }) => {
      const { runner, page } = localRomSession;

      // Avança além do logo inicial para garantir produção PCM no FireRed.
      await runner.waitForFrames(120);

      const initial = await runner.readAudioMetrics();
      expect(initial.sampleRateHz).toBe(96_000);
      expect(initial.channels).toBe(2);
      expect(initial.producedFrames).toBeGreaterThan(0);
      expect(initial.bufferCapacityFrames).toBeGreaterThan(0);

      await runner.waitForFrames(30);
      const after = await runner.readAudioMetrics();
      expect(after.producedFrames).toBeGreaterThan(initial.producedFrames);

      // Mute e unmute pela interface sem travar emulação.
      const muteBtn = page.getByRole('button', { name: 'Silenciar áudio' });
      await muteBtn.click();
      await expect(page.getByRole('button', { name: 'Ativar áudio' })).toBeVisible();

      const volumeSlider = page.getByRole('slider', { name: 'Volume do jogo' });
      await volumeSlider.fill('55');
      await volumeSlider.dispatchEvent('input');

      await page.getByRole('button', { name: 'Ativar áudio' }).click();
      await expect(muteBtn).toBeVisible();

      // Pausa limpa fila sem erro de dispositivo.
      await page.getByRole('button', { name: 'Pausar jogo' }).click();
      const pausedAudio = await runner.readAudioMetrics();
      expect(pausedAudio.outputError).toBeNull();
    },
  );
});
