import { afterEach, describe, expect, it } from 'vitest';
import { OverlayPreferencesService } from './overlay-preferences.service';
import type { OverlayPreferences } from '../models/overlay.model';

const firstRom = 'a'.repeat(64);
const secondRom = 'b'.repeat(64);

describe('OverlayPreferencesService', () => {
  const service = new OverlayPreferencesService();

  afterEach(() => localStorage.clear());

  it('persists preferences independently for each ROM', () => {
    const bilingual: OverlayPreferences = {
      mode: 'bilingual',
      position: 'above',
      customPosition: false,
      positionXPercent: 50,
      positionYPercent: 50,
      contrast: 'high',
      opacity: 0.8,
      fontScale: 1.25,
      widthPercent: 75,
      durationSeconds: 30,
      showFurigana: true,
    };
    service.save(firstRom, bilingual);

    expect(service.load(firstRom)).toEqual(bilingual);
    expect(service.load(secondRom).mode).toBe('off');
  });

  it('clamps persisted numeric preferences to supported ranges', () => {
    localStorage.setItem(
      `kotobaboy.emulator.overlay.v1:${firstRom}`,
      JSON.stringify({
        mode: 'subtitle',
        position: 'above',
        customPosition: true,
        positionXPercent: -20,
        positionYPercent: 150,
        contrast: 'high',
        opacity: 5,
        fontScale: 0,
        widthPercent: 150,
        durationSeconds: 1,
        showFurigana: 'yes',
      }),
    );

    expect(service.load(firstRom)).toMatchObject({
      mode: 'subtitle',
      position: 'above',
      customPosition: true,
      positionXPercent: 0,
      positionYPercent: 100,
      contrast: 'high',
      opacity: 1,
      fontScale: 0.75,
      widthPercent: 100,
      durationSeconds: 3,
      showFurigana: false,
    });
  });

  it('keeps legacy above and below presets until the user moves the overlay', () => {
    localStorage.setItem(
      `kotobaboy.emulator.overlay.v1:${firstRom}`,
      JSON.stringify({ mode: 'subtitle', position: 'above' }),
    );
    expect(service.load(firstRom)).toMatchObject({
      position: 'above',
      customPosition: false,
      positionXPercent: 50,
      positionYPercent: 15,
    });

    localStorage.setItem(
      `kotobaboy.emulator.overlay.v1:${secondRom}`,
      JSON.stringify({ mode: 'subtitle', position: 'below' }),
    );
    expect(service.load(secondRom)).toMatchObject({
      position: 'below',
      customPosition: false,
      positionXPercent: 50,
      positionYPercent: 85,
    });
  });

  it('returns defaults for malformed storage and rejects invalid ROM keys', () => {
    localStorage.setItem(`kotobaboy.emulator.overlay.v1:${firstRom}`, '{invalid');
    service.save('../outside', {
      mode: 'subtitle',
      position: 'above',
      customPosition: false,
      positionXPercent: 50,
      positionYPercent: 50,
      contrast: 'high',
      opacity: 1,
      fontScale: 1,
      widthPercent: 100,
      durationSeconds: 15,
      showFurigana: false,
    });

    expect(service.load(firstRom).mode).toBe('off');
    expect(localStorage.getItem('kotobaboy.emulator.overlay.v1:../outside')).toBeNull();
  });
});
