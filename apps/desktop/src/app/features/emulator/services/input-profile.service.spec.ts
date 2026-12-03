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
});
