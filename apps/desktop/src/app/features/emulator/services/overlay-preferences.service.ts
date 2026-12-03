import { Injectable } from '@angular/core';
import type { OverlayPreferences } from '../models/overlay.model';

const DEFAULTS: OverlayPreferences = {
  mode: 'off',
  position: 'below',
  opacity: 0.9,
  fontScale: 1,
  widthPercent: 90,
  durationSeconds: 15,
};

@Injectable({ providedIn: 'root' })
export class OverlayPreferencesService {
  load(romSha256: string): OverlayPreferences {
    if (!/^[a-f0-9]{64}$/i.test(romSha256)) return { ...DEFAULTS };
    try {
      const value: unknown = JSON.parse(
        globalThis.localStorage.getItem(`kotobaboy.emulator.overlay.v1:${romSha256}`) ?? 'null',
      );
      if (typeof value !== 'object' || value === null) return { ...DEFAULTS };
      const settings = value as Record<string, unknown>;
      return {
        mode:
          settings['mode'] === 'subtitle' || settings['mode'] === 'bilingual'
            ? settings['mode']
            : 'off',
        position: settings['position'] === 'above' ? 'above' : 'below',
        opacity: this.clamp(settings['opacity'], 0.35, 1, DEFAULTS.opacity),
        fontScale: this.clamp(settings['fontScale'], 0.75, 1.75, DEFAULTS.fontScale),
        widthPercent: this.clamp(settings['widthPercent'], 45, 100, DEFAULTS.widthPercent),
        durationSeconds: this.clamp(settings['durationSeconds'], 3, 120, DEFAULTS.durationSeconds),
      };
    } catch {
      return { ...DEFAULTS };
    }
  }

  save(romSha256: string, preferences: OverlayPreferences): void {
    if (!/^[a-f0-9]{64}$/i.test(romSha256)) return;
    try {
      globalThis.localStorage.setItem(
        `kotobaboy.emulator.overlay.v1:${romSha256}`,
        JSON.stringify(preferences),
      );
    } catch {
      // Overlay preferences are optional; a storage failure must not affect emulation.
    }
  }

  private clamp(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.max(min, Math.min(max, value));
  }
}
