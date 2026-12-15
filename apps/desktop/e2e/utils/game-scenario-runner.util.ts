import { expect, type Page } from '@playwright/test';
import crypto from 'node:crypto';
import type {
  AudioMetricsSnapshot,
  FrameObservation,
  GameScenario,
  GbaButton,
} from '../models/local-rom.model';

const GBA_KEY_BITMASK: Record<GbaButton, number> = {
  A: 1 << 0,
  B: 1 << 1,
  Select: 1 << 2,
  Start: 1 << 3,
  Right: 1 << 4,
  Left: 1 << 5,
  Up: 1 << 6,
  Down: 1 << 7,
  R: 1 << 8,
  L: 1 << 9,
};

export function encodeButtonsMask(buttons: GbaButton[]): number {
  return buttons.reduce((mask, button) => mask | GBA_KEY_BITMASK[button], 0);
}

export class GameScenarioRunner {
  constructor(private readonly page: Page) {}

  async invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
    return this.page.evaluate(
      async ({ command, payload }) => {
        const internals = (
          window as unknown as {
            __TAURI_INTERNALS__?: {
              invoke: (c: string, a?: Record<string, unknown>) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        if (!internals) {
          throw new Error('__TAURI_INTERNALS__ unavailable in WebView2 context');
        }
        return internals.invoke(command, payload);
      },
      { command: cmd, payload: args },
    ) as Promise<T>;
  }

  async readFramePacket(): Promise<FrameObservation> {
    const readOnce = async () =>
      this.page.evaluate(async () => {
        const internals = (
          window as unknown as {
            __TAURI_INTERNALS__?: { invoke: (c: string) => Promise<unknown> };
          }
        ).__TAURI_INTERNALS__;
        if (!internals) {
          throw new Error('__TAURI_INTERNALS__ unavailable');
        }
        const rawResult = await internals.invoke('read_latest_frame');
        const buffer =
          rawResult instanceof ArrayBuffer
            ? rawResult
            : ArrayBuffer.isView(rawResult)
              ? rawResult.buffer.slice(rawResult.byteOffset, rawResult.byteOffset + rawResult.byteLength)
              : null;
        if (!buffer || buffer.byteLength < 28) {
          return null;
        }
        const view = new DataView(buffer);
        const sequence = Number(view.getBigUint64(0, true));
        const width = view.getUint32(16, true);
        const height = view.getUint32(20, true);
        const rgba = Array.from(new Uint8Array(buffer, 28));
        let nonZeroPixels = 0;
        for (let i = 0; i < rgba.length; i += 4) {
          if ((rgba[i] ?? 0) !== 0 || (rgba[i + 1] ?? 0) !== 0 || (rgba[i + 2] ?? 0) !== 0) {
            nonZeroPixels += 1;
          }
        }
        return { sequence, width, height, nonZeroPixels, rgba };
      });

    let raw: Awaited<ReturnType<typeof readOnce>> = null;
    await expect
      .poll(
        async () => {
          raw = await readOnce();
          return raw !== null;
        },
        { timeout: 10_000 },
      )
      .toBe(true);

    if (!raw) {
      throw new Error('No valid framebuffer packet returned from read_latest_frame');
    }

    const valid = raw as NonNullable<typeof raw>;
    const frameHash = crypto
      .createHash('sha256')
      .update(Buffer.from(valid.rgba))
      .digest('hex');

    return {
      sequence: valid.sequence,
      width: valid.width,
      height: valid.height,
      nonZeroPixels: valid.nonZeroPixels,
      frameHash,
    };
  }

  async readCanvasSnapshot(): Promise<{ width: number; height: number; nonZeroPixels: number; frameHash: string }> {
    const data = await this.page.evaluate(() => {
      const canvas = document.querySelector('canvas[aria-label="Tela do jogo"]') as HTMLCanvasElement | null;
      if (!canvas) return null;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let nonZeroPixels = 0;
      for (let i = 0; i < img.data.length; i += 4) {
        if ((img.data[i] ?? 0) !== 0 || (img.data[i + 1] ?? 0) !== 0 || (img.data[i + 2] ?? 0) !== 0) {
          nonZeroPixels += 1;
        }
      }
      return { width: canvas.width, height: canvas.height, nonZeroPixels, rgba: Array.from(img.data) };
    });
    if (!data) {
      throw new Error('Emulator canvas not available');
    }
    const frameHash = crypto.createHash('sha256').update(Buffer.from(data.rgba)).digest('hex');
    return { width: data.width, height: data.height, nonZeroPixels: data.nonZeroPixels, frameHash };
  }

  async waitForFrames(deltaFrames: number, timeoutMs = 15_000): Promise<FrameObservation> {
    const start = await this.readFramePacket();
    const target = start.sequence + deltaFrames;
    await expect
      .poll(async () => (await this.readFramePacket()).sequence, { timeout: timeoutMs })
      .toBeGreaterThanOrEqual(target);
    return this.readFramePacket();
  }

  async pressButtons(buttons: GbaButton[], holdFrames: number): Promise<void> {
    const mask = encodeButtonsMask(buttons);
    await this.invoke('set_emulator_keys', { keys: mask });
    try {
      await this.waitForFrames(Math.max(1, holdFrames));
    } finally {
      await this.invoke('set_emulator_keys', { keys: 0 });
    }
  }

  async readAudioMetrics(): Promise<AudioMetricsSnapshot> {
    return this.invoke<AudioMetricsSnapshot>('audio_diagnostics');
  }

  async readMemory(
    domain: 'wram' | 'iwram' | 'vram' | 'oam',
    offset: number,
    length: number,
  ): Promise<number[]> {
    return this.invoke<number[]>('read_emulator_memory', { domain, offset, length });
  }

  async runScenario(scenario: GameScenario): Promise<FrameObservation[]> {
    const observations: FrameObservation[] = [];
    for (const step of scenario.steps) {
      switch (step.type) {
        case 'waitFrames':
          observations.push(await this.waitForFrames(step.frames));
          break;
        case 'press':
          await this.pressButtons(step.buttons, step.holdFrames);
          observations.push(await this.readFramePacket());
          break;
        case 'pause':
          await this.invoke('pause_emulator');
          break;
        case 'resume':
          await this.invoke('resume_emulator');
          break;
        case 'stepFrame':
          await this.invoke('advance_emulator_frame');
          observations.push(await this.readFramePacket());
          break;
        case 'saveQuickState':
          await this.invoke('save_state');
          break;
        case 'loadQuickState':
          await this.invoke('load_state');
          break;
      }
    }
    return observations;
  }
}
