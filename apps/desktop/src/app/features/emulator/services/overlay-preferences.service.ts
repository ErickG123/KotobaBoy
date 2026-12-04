import { Injectable } from '@angular/core';
import type { OverlayPreferences } from '../models/overlay.model';

export const DEFAULT_OVERLAY_PREFERENCES: OverlayPreferences = {
  mode: 'off',
  position: 'below',
  contrast: 'standard',
  opacity: 0.9,
  fontScale: 1,
  widthPercent: 90,
  durationSeconds: 15,
  showFurigana: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable({ providedIn: 'root' })
export class OverlayPreferencesService {
  load(romSha256: string): OverlayPreferences {
    if (!/^[a-f0-9]{64}$/i.test(romSha256)) return { ...DEFAULT_OVERLAY_PREFERENCES };
    try {
      const value: unknown = JSON.parse(
        globalThis.localStorage.getItem(`kotobaboy.emulator.overlay.v1:${romSha256}`) ?? 'null',
      );
      return this.normalize(value);
    } catch {
      return { ...DEFAULT_OVERLAY_PREFERENCES };
    }
  }

  save(romSha256: string, preferences: OverlayPreferences): void {
    if (!/^[a-f0-9]{64}$/i.test(romSha256)) return;
    try {
      globalThis.localStorage.setItem(
        `kotobaboy.emulator.overlay.v1:${romSha256}`,
        JSON.stringify(this.normalize(preferences)),
      );
    } catch {
      // Overlay preferences are optional; a storage failure must not affect emulation.
    }
  }

  private clamp(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.max(min, Math.min(max, value));
  }

  private normalize(value: unknown): OverlayPreferences {
    if (!isRecord(value)) return { ...DEFAULT_OVERLAY_PREFERENCES };
    return {
      mode: value['mode'] === 'subtitle' || value['mode'] === 'bilingual' ? value['mode'] : 'off',
      position: value['position'] === 'above' ? 'above' : 'below',
      contrast: value['contrast'] === 'high' ? 'high' : 'standard',
      opacity: this.clamp(value['opacity'], 0.35, 1, DEFAULT_OVERLAY_PREFERENCES.opacity),
      fontScale: this.clamp(value['fontScale'], 0.75, 1.75, DEFAULT_OVERLAY_PREFERENCES.fontScale),
      widthPercent: this.clamp(
        value['widthPercent'],
        45,
        100,
        DEFAULT_OVERLAY_PREFERENCES.widthPercent,
      ),
      durationSeconds: this.clamp(
        value['durationSeconds'],
        3,
        120,
        DEFAULT_OVERLAY_PREFERENCES.durationSeconds,
      ),
      showFurigana: value['showFurigana'] === true,
    };
  }
}
