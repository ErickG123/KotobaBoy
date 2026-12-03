import { describe, expect, it } from 'vitest';
import type { GameProfile } from '../../game-profiles/public-api';
import {
  characterErrorRate,
  mapGameProfileRegionsToImage,
  rectangleFromPoints,
  regionFromSelection,
} from './ocr-lab.util';

const gameProfile: GameProfile = {
  schemaVersion: 1,
  id: 'profile-1',
  name: 'Perfil teste',
  gameSha256: 'a'.repeat(64),
  platform: 'gbc',
  gameRevision: null,
  strategy: 'ocr',
  regions: [
    {
      id: 'region-1',
      name: 'Diálogo',
      order: 1,
      x: 8,
      y: 90,
      width: 144,
      height: 48,
      preprocessing: 'gray-contrast-4x',
    },
  ],
};

describe('OCR Lab selection geometry', () => {
  it('keeps drag direction independent and maps normalized selection to source pixels', () => {
    const selection = rectangleFromPoints({ x: 0.75, y: 0.8 }, { x: 0.25, y: 0.2 });
    expect(selection).toEqual({ left: 0.25, top: 0.2, width: 0.5, height: 0.6000000000000001 });
    expect(regionFromSelection(selection, { width: 160, height: 144 }, 'region-1', 1)).toEqual({
      id: 'region-1',
      order: 1,
      x: 40,
      y: 28,
      width: 80,
      height: 88,
    });
  });

  it('clamps edge-aligned selections and rejects invalid bounds', () => {
    expect(
      regionFromSelection(
        { left: 0.75, top: 0.5, width: 0.25, height: 0.5 },
        { width: 160, height: 144 },
        'edge',
        2,
      ),
    ).toMatchObject({ x: 120, y: 72, width: 40, height: 72 });
    expect(
      regionFromSelection(
        { left: 0.9, top: 0, width: 0.2, height: 1 },
        { width: 160, height: 144 },
        'invalid',
        3,
      ),
    ).toBeNull();
  });
});

describe('OCR Lab character error rate', () => {
  it('compares Unicode code points without normalizing dakuten or punctuation', () => {
    expect(characterErrorRate('が。', 'か。')).toBe(0.5);
    expect(characterErrorRate('か\u3099', 'が')).toBe(1);
    expect(characterErrorRate('猫。', '猫！')).toBe(0.5);
  });

  it('returns unavailable for missing or oversized references', () => {
    expect(characterErrorRate('', 'text')).toBeNull();
    expect(characterErrorRate('猫'.repeat(2049), '猫')).toBeNull();
    expect(characterErrorRate('猫', '猫'.repeat(2049))).toBeNull();
  });
});

describe('Game Profile region mapping', () => {
  it('scales native regions and keeps their name and preprocessing', () => {
    expect(
      mapGameProfileRegionsToImage(gameProfile, { width: 320, height: 288 }, 'A'.repeat(64), 'gbc'),
    ).toMatchObject([
      {
        order: 1,
        name: 'Diálogo',
        x: 16,
        y: 180,
        width: 288,
        height: 96,
        preprocessing: 'gray-contrast-4x',
      },
    ]);
  });

  it('rejects another ROM, platform, or image aspect ratio', () => {
    expect(
      mapGameProfileRegionsToImage(gameProfile, { width: 320, height: 288 }, 'b'.repeat(64), 'gbc'),
    ).toBeNull();
    expect(
      mapGameProfileRegionsToImage(gameProfile, { width: 320, height: 288 }, 'a'.repeat(64), 'gb'),
    ).toBeNull();
    expect(
      mapGameProfileRegionsToImage(gameProfile, { width: 320, height: 240 }, 'a'.repeat(64), 'gbc'),
    ).toBeNull();
  });
});
