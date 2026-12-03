import { describe, expect, it } from 'vitest';
import { DEFAULT_GAMEPAD_BUTTON_BINDINGS } from '../../../core/utils/input-mapping';
import { EmulatorInputProfileService } from './input-profile.service';

describe('EmulatorInputProfileService', () => {
  it('keeps gamepad bindings and deadzone isolated by game and device', () => {
    const service = new EmulatorInputProfileService();
    const gameSha256 = 'a'.repeat(64);
    const deviceId = 'test-gamepad-device';
    localStorage.removeItem(`kotobaboy.emulator.input-profile.v1.${gameSha256}.${deviceId}`);
    localStorage.removeItem('kotobaboy.gamepad-button-bindings.v1');

    const profile = service.load(gameSha256, deviceId);
    profile.buttonBindings = { ...profile.buttonBindings, a: 7 };
    profile.axisBindings = { ...profile.axisBindings, right: { axis: 3, direction: -1 } };
    profile.axisCalibrations = { 3: { minimum: -0.9, center: 0.08, maximum: 0.72 } };
    profile.deadzone = 0.35;
    service.save(profile);

    expect(service.load(gameSha256, deviceId)).toEqual(profile);
    expect(service.load(gameSha256, 'legacy-device').axisBindings.right).toEqual({
      axis: 0,
      direction: 1,
    });
    expect(service.load('b'.repeat(64), deviceId).buttonBindings).toEqual(
      DEFAULT_GAMEPAD_BUTTON_BINDINGS,
    );
    expect(service.load(gameSha256, 'other-gamepad-device').deadzone).toBe(0.5);
    localStorage.removeItem(`kotobaboy.emulator.input-profile.v1.${gameSha256}.${deviceId}`);
  });

  it('ignores malformed or out-of-range axis calibration values', () => {
    const service = new EmulatorInputProfileService();
    const gameSha256 = 'c'.repeat(64);
    const deviceId = 'invalid-calibration-device';
    const key = `kotobaboy.emulator.input-profile.v1.${gameSha256}.${deviceId}`;
    localStorage.setItem(
      key,
      JSON.stringify({
        axisCalibrations: {
          0: { minimum: -1.2, center: 0, maximum: 1 },
          1: { minimum: -0.8, center: 0.1, maximum: 0.9 },
          16: { minimum: -1, center: 0, maximum: 1 },
        },
      }),
    );

    expect(service.load(gameSha256, deviceId).axisCalibrations).toEqual({
      1: { minimum: -0.8, center: 0.1, maximum: 0.9 },
    });
    localStorage.removeItem(key);
  });
});
