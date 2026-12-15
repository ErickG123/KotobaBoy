import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '../../fixtures/desktop-process.fixture';

function resolveLocalRomPath(): string | null {
  const fromEnv = process.env['KOTOBABOY_LOCAL_ROM_PATH'];
  if (fromEnv && fs.existsSync(fromEnv)) {
    return path.resolve(fromEnv);
  }
  const repoRoot = path.resolve(__dirname, '../../../../..');
  const candidate = path.join(repoRoot, 'firered.gba');
  return fs.existsSync(candidate) ? candidate : null;
}

function resolvePythonExecutable(): string {
  const repoRoot = path.resolve(__dirname, '../../../../..');
  const venvPython = path.join(repoRoot, 'services', 'ocr-worker', '.venv', 'Scripts', 'python.exe');
  return fs.existsSync(venvPython) ? venvPython : 'python';
}

function registerRomInIsolatedDb(dbPath: string, romPath: string, sha256: string, sizeBytes: number): void {
  const script = [
    'import sqlite3, sys, time',
    'db_path, sha256, rom_path, size_bytes = sys.argv[1:5]',
    'conn = sqlite3.connect(db_path)',
    'conn.execute("INSERT OR REPLACE INTO games (sha256, platform, path, size_bytes, added_at, last_played_at) VALUES (?, ?, ?, ?, ?, ?)", (sha256, "gba", rom_path, int(size_bytes), int(time.time()), int(time.time())))',
    'conn.commit()',
    'conn.close()',
  ].join('\n');

  execFileSync(resolvePythonExecutable(), ['-c', script, dbPath, sha256, romPath, String(sizeBytes)], {
    stdio: 'pipe',
  });
}

test.describe('Desktop real — Sessão mGBA com ROM local (opt-in)', () => {
  test(
    'deve carregar firered.gba pela biblioteca, avançar quadros 240x160, produzir PCM e testar pausa/save state',
    { tag: ['@desktop', '@integration', '@local-rom'] },
    async ({ desktopApp }) => {
      const romPath = resolveLocalRomPath();
      test.skip(!romPath, 'ROM local firered.gba não presente na raiz (teste opt-in local).');
      if (!romPath) return;

      const { page, appDataDir } = desktopApp;
      const romBuffer = fs.readFileSync(romPath);
      const sha256 = crypto.createHash('sha256').update(romBuffer).digest('hex');
      const dbPath = path.join(appDataDir, 'kotobaboy.sqlite3');

      await expect(page.locator('aside')).toBeVisible({ timeout: 15_000 });
      registerRomInIsolatedDb(dbPath, romPath, sha256, romBuffer.byteLength);

      await page.locator('aside a[href="/library"]').click();
      await page.reload();
      await expect(page.locator('aside')).toBeVisible({ timeout: 15_000 });
      await page.locator('aside a[href="/library"]').click();

      await expect(
        page.getByRole('heading', { name: path.basename(romPath), exact: true }),
      ).toBeVisible({ timeout: 10_000 });

      await page.getByRole('button', { name: 'Jogar' }).first().click();
      await expect(page).toHaveURL(/\/emulator$/);

      const canvas = page.getByLabel('Tela do jogo');
      await expect(canvas).toBeVisible({ timeout: 10_000 });

      await expect
        .poll(async () =>
          canvas.evaluate((el) => {
            const c = el as HTMLCanvasElement;
            return { width: c.width, height: c.height };
          }),
        )
        .toEqual({ width: 240, height: 160 });

      // Confirma avanço real de quadros no mGBA (pacote binário read_latest_frame) e produção de áudio PCM.
      const readFrameSeq = async (): Promise<number> =>
        page.evaluate(async () => {
          const internals = (
            window as unknown as {
              __TAURI_INTERNALS__?: { invoke: (cmd: string) => Promise<ArrayBuffer> };
            }
          ).__TAURI_INTERNALS__;
          if (!internals) return 0;
          const buffer = await internals.invoke('read_latest_frame');
          if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 28) return 0;
          return Number(new DataView(buffer).getBigUint64(0, true));
        });

      const firstSeq = await readFrameSeq();
      await expect.poll(readFrameSeq, { timeout: 10_000 }).toBeGreaterThan(firstSeq + 10);

      const audio = await page.evaluate(async () => {
        const internals = (
          window as unknown as {
            __TAURI_INTERNALS__?: { invoke: (cmd: string) => Promise<unknown> };
          }
        ).__TAURI_INTERNALS__;
        if (!internals) throw new Error('__TAURI_INTERNALS__ missing');
        return internals.invoke('audio_diagnostics') as Promise<{
          producedFrames: number;
          sampleRateHz: number;
          channels: number;
        }>;
      });
      expect(audio.sampleRateHz).toBe(96_000);
      expect(audio.channels).toBe(2);
      expect(audio.producedFrames).toBeGreaterThan(0);

      // Pausa, avança 1 quadro, salva e carrega save state rápido.
      await page.getByRole('button', { name: 'Pausar jogo' }).click();
      const stepBtn = page.getByRole('button', { name: 'Avançar um quadro' });
      await expect(stepBtn).toBeVisible();
      await stepBtn.click();

      await page.getByRole('button', { name: 'Salvar estado rápido' }).click();
      await page.getByRole('button', { name: 'Carregar estado rápido' }).click();
      await page.getByRole('button', { name: 'Continuar jogo' }).click();
      await expect(page.getByRole('button', { name: 'Pausar jogo' })).toBeVisible();
    },
  );
});
