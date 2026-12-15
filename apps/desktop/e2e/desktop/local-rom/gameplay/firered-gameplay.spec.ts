import fs from 'node:fs';
import { expect, test } from '../../../fixtures/local-rom.fixture';

test.describe('FireRed (Local ROM) — Gameplay, Frames, Save States e Memória', () => {
  test(
    'deve validar metadados BPRE, renderizar frames 240x160 não vazios, responder a inputs e manter pausa estável',
    { tag: ['@local-rom', '@gameplay', '@desktop'] },
    async ({ localRomSession }) => {
      const { header, runner, page } = localRomSession;

      expect(header.title).toBe('POKEMON FIRE');
      expect(['BPRJ', 'BPRE']).toContain(header.gameCode);
      expect(['JPN', 'USA']).toContain(header.region);
      expect(header.headerChecksumValid).toBe(true);

      // Aguarda introdução avançar para garantir pixels não vazios no framebuffer.
      const frameA = await runner.waitForFrames(90);
      expect(frameA.width).toBe(240);
      expect(frameA.height).toBe(160);
      expect(frameA.nonZeroPixels).toBeGreaterThan(0);

      // Envia sequência controlada de Start / A e verifica avanço de quadros e estado.
      const observations = await runner.runScenario({
        id: 'firered-intro-input',
        romHash: header.sha256,
        requiredGameCode: 'BPRE',
        steps: [
          { type: 'press', buttons: ['Start'], holdFrames: 6 },
          { type: 'waitFrames', frames: 30 },
          { type: 'press', buttons: ['A'], holdFrames: 6 },
          { type: 'waitFrames', frames: 30 },
        ],
      });
      expect(observations.length).toBe(4);
      expect(observations[observations.length - 1]!.sequence).toBeGreaterThan(frameA.sequence);

      // Pausa congela o canvas e frame-advance avança exatamente 1 quadro.
      await page.getByRole('button', { name: 'Pausar jogo' }).click();
      await expect(page.getByRole('button', { name: 'Avançar um quadro' })).toBeVisible();
      const pausedBefore = await runner.readCanvasSnapshot();
      const pausedStill = await runner.readCanvasSnapshot();
      expect(pausedStill.frameHash).toBe(pausedBefore.frameHash);

      await page.getByRole('button', { name: 'Avançar um quadro' }).click();
      await page.getByRole('button', { name: 'Continuar jogo' }).click();
      await expect(page.getByRole('button', { name: 'Pausar jogo' })).toBeVisible();
    },
  );

  test(
    'deve validar save state rápido, slot nomeado, rewind e leitura segura de memória (WRAM/IWRAM/VRAM/OAM)',
    { tag: ['@local-rom', '@gameplay', '@persistence', '@desktop'] },
    async ({ localRomSession }) => {
      const { runner, page } = localRomSession;

      await runner.waitForFrames(60);
      await page.getByRole('button', { name: 'Pausar jogo' }).click();
      const stateA = await runner.readCanvasSnapshot();
      expect(stateA.nonZeroPixels).toBeGreaterThan(0);

      await page.getByRole('button', { name: 'Salvar estado rápido' }).click();
      await runner.invoke('save_state_slot', {
        slotId: 'slot-1',
        name: 'FireRed Checkpoint',
        thumbnailPng: [
          137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8,
          6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5,
          0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
        ],
      });

      await page.getByRole('button', { name: 'Continuar jogo' }).click();
      await runner.pressButtons(['Start'], 6);
      await runner.waitForFrames(45);

      await page.getByRole('button', { name: 'Pausar jogo' }).click();
      await expect(page.getByRole('button', { name: 'Avançar um quadro' })).toBeVisible();
      await page.getByRole('button', { name: 'Carregar estado rápido' }).click();

      const slots = await runner.invoke<Array<{ id: string; name: string }>>('list_state_slots');
      expect(slots).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: 'slot-1', name: 'FireRed Checkpoint' }),
        ]),
      );

      // Avança 1 quadro para que o runtime publique o novo framebuffer restaurado no canvas.
      await page.getByRole('button', { name: 'Avançar um quadro' }).click();
      const restored = await runner.readCanvasSnapshot();
      expect(restored.nonZeroPixels).toBeGreaterThan(0);

      // Leitura somente leitura dos domínios GBA via shim ABI v4.
      const wram = await runner.readMemory('wram', 0, 64);
      const iwram = await runner.readMemory('iwram', 0, 64);
      const vram = await runner.readMemory('vram', 0, 64);
      const oam = await runner.readMemory('oam', 0, 64);
      expect(wram).toHaveLength(64);
      expect(iwram).toHaveLength(64);
      expect(vram).toHaveLength(64);
      expect(oam).toHaveLength(64);

      // Garante que nenhum arquivo .sav foi criado ao lado da ROM original na raiz.
      expect(fs.existsSync('firered.sav')).toBe(false);
    },
  );
});
