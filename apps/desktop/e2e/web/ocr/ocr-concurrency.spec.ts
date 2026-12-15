import {
  FIXTURE_GAMES,
  FIXTURE_OCR_RESULT,
  FIXTURE_ROM_GB,
  FIXTURE_ROM_GBA,
} from '../../fixtures/test-data.data';
import { expect, test } from '../../fixtures/tauri-web.fixture';

test.describe('OCR e concorrência com emulação', () => {
  test.use({
    mockScenario: {
      games: FIXTURE_GAMES,
      activeRom: FIXTURE_ROM_GB,
      ocrReady: true,
      deferOcr: true,
    },
  });

  test(
    'deve manter a interface responsiva durante OCR lento e exibir texto japonês ao concluir',
    { tag: ['@ocr', '@regression'] },
    async ({ emulatorPage, ipc }) => {
      await emulatorPage.goto();
      await ipc.setNextSelectRom(FIXTURE_ROM_GB);
      await emulatorPage.openRomButton.click();
      await expect(emulatorPage.viewport).toBeVisible();

      await emulatorPage.selectCropRegion();
      await expect(emulatorPage.ocrReadButton).toBeEnabled();
      await emulatorPage.ocrReadButton.click();

      await expect(emulatorPage.ocrCancelButton).toBeVisible();
      await expect.poll(() => ipc.pendingOcrCount()).toBe(1);

      // Enquanto o OCR está em andamento, controles de áudio e emulação continuam responsivos.
      await emulatorPage.muteButton.click();
      await expect(emulatorPage.unmuteButton).toBeVisible();
      await emulatorPage.pauseButton.click();
      await expect(emulatorPage.resumeButton).toBeVisible();
      await emulatorPage.resumeButton.click();
      await expect(emulatorPage.pauseButton).toBeVisible();

      // Conclui o OCR controlado e valida preservação dos caracteres japoneses.
      const resolved = await ipc.resolvePendingOcr(FIXTURE_OCR_RESULT);
      expect(resolved).toBe(true);

      await expect(emulatorPage.ocrCancelButton).toBeHidden();
      await expect(emulatorPage.learningPanel).toContainText('冒険');
    },
  );

  test(
    'deve descartar resultado OCR obsoleto após troca de ROM durante processamento',
    { tag: ['@ocr', '@regression'] },
    async ({ emulatorPage, ipc }) => {
      await emulatorPage.goto();
      await ipc.setNextSelectRom(FIXTURE_ROM_GB);
      await emulatorPage.openRomButton.click();
      await expect(emulatorPage.viewport).toBeVisible();

      await emulatorPage.selectCropRegion();
      await emulatorPage.ocrReadButton.click();
      await expect.poll(() => ipc.pendingOcrCount()).toBe(1);

      // Troca para ROM B enquanto o job OCR da ROM A ainda está pendente.
      await ipc.setNextSelectRom(FIXTURE_ROM_GBA);
      await emulatorPage.openRomButton.click();
      await expect.poll(async () => (await ipc.calls('select_and_load_rom')).length).toBe(2);

      // Libera o resultado antigo da ROM A e confirma que não sobrescreve o painel da ROM B.
      await ipc.resolvePendingOcr({
        text: 'TEXTO OBSOLETO DO JOGO A',
        modelRevision: 'stale-v1',
        elapsedMs: 50,
      });

      await expect(emulatorPage.learningPanel).not.toContainText('TEXTO OBSOLETO DO JOGO A');
    },
  );

  test(
    'deve permitir cancelar OCR em andamento e recuperar após falha controlada do worker',
    { tag: ['@ocr', '@regression'] },
    async ({ emulatorPage, ipc }) => {
      await emulatorPage.goto();
      await ipc.setNextSelectRom(FIXTURE_ROM_GB);
      await emulatorPage.openRomButton.click();
      await expect(emulatorPage.viewport).toBeVisible();
      await emulatorPage.selectCropRegion();
      await emulatorPage.ocrReadButton.click();
      await expect(emulatorPage.ocrCancelButton).toBeVisible();

      await emulatorPage.ocrCancelButton.click();
      await expect(emulatorPage.ocrCancelButton).toBeHidden();
      expect((await ipc.calls('cancel_ocr')).length).toBe(1);

      // Nova tentativa com falha controlada do worker não trava a aplicação.
      await emulatorPage.selectCropRegion();
      await emulatorPage.ocrReadButton.click();
      await expect.poll(() => ipc.pendingOcrCount()).toBe(1);
      await ipc.rejectPendingOcr('Worker Python indisponível no momento.');

      await expect(emulatorPage.ocrCancelButton).toBeHidden();
      await expect(emulatorPage.pauseButton).toBeVisible();
    },
  );
});
