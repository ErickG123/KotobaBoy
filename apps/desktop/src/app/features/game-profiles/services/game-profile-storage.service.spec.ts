import { describe, expect, it } from 'vitest';
import { GameProfileStorageService } from './game-profile-storage.service';
import type { GameProfile } from '../models/game-profile.model';

const gbHash = 'c'.repeat(64);
const gbaHash = 'd'.repeat(64);

function profile(gameSha256: string, platform: GameProfile['platform'] = 'gb'): GameProfile {
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: 'Caixa de diálogo',
    gameSha256,
    platform,
    gameRevision: null,
    strategy: 'ocr',
    regions: [
      {
        id: 'dialogue-box',
        name: 'Diálogo',
        order: 1,
        x: 8,
        y: 88,
        width: 144,
        height: 48,
        preprocessing: 'nearest-4x',
      },
    ],
  };
}

describe('GameProfileStorageService', () => {
  it('stores profiles only under the exact ROM hash and validates package identity', () => {
    const service = new GameProfileStorageService();
    const first = profile(gbHash);
    expect(service.save(first)).toBe(true);
    expect(service.list(gbHash)).toEqual([first]);
    expect(service.list(gbaHash)).toEqual([]);

    const serialized = service.serialize(first);
    expect(serialized).not.toBeNull();
    expect(service.parsePackage(serialized ?? '', gbHash)?.profile.gameSha256).toBe(gbHash);
    expect(service.parsePackage(serialized ?? '', gbaHash)).toBeNull();
    service.remove(gbHash, first.id);
  });

  it('rejects unsafe strategies and out-of-bounds platform regions', () => {
    const service = new GameProfileStorageService();
    const valid = profile(gbHash);
    const unsafe = {
      schemaVersion: 1,
      source: 'manual',
      profile: { ...valid, strategy: 'memory' },
    };
    expect(service.parsePackage(JSON.stringify(unsafe), gbHash)).toBeNull();

    const invalid = profile(gbaHash, 'gba');
    invalid.regions[0].x = 200;
    expect(service.save(invalid)).toBe(false);
    expect(service.parsePackage('', gbHash)).toBeNull();
  });
});
