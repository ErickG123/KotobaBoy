import { describe, expect, it } from 'vitest';
import type { EmulatorCheatEntry } from '../models/cheat-entry.model';
import { EmulatorCheatProfileService } from './emulator-cheat-profile.service';

describe('EmulatorCheatProfileService', () => {
  it('isolates local cheat lists by ROM hash and rejects corrupt profiles', () => {
    const service = new EmulatorCheatProfileService();
    const firstHash = 'a'.repeat(64);
    const secondHash = 'b'.repeat(64);
    const cheat: EmulatorCheatEntry = {
      id: 'homebrew-ram-test',
      name: 'RAM test',
      code: 'C000:42',
      format: 'game_boy_vba',
      origin: 'manual',
      enabled: false,
    };
    expect(service.save(firstHash, [cheat])).toBe(true);
    expect(service.load(firstHash)).toEqual([cheat]);
    expect(service.load(secondHash)).toEqual([]);
    localStorage.setItem(`kotobaboy.emulator.cheats.v1.${secondHash}`, '[{"invalid":true}]');
    expect(service.load(secondHash)).toEqual([]);
    expect(service.save('../outside', [cheat])).toBe(false);
    localStorage.removeItem(`kotobaboy.emulator.cheats.v1.${firstHash}`);
    localStorage.removeItem(`kotobaboy.emulator.cheats.v1.${secondHash}`);
  });
});
