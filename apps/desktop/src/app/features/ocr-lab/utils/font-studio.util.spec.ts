import { describe, expect, it } from 'vitest';
import {
  computeGlyphFingerprint,
  createFontGlyphSample,
  exportVersionedCharTable,
  hammingDistanceHex,
  importVersionedCharTable,
  matchGlyphWithAbstention,
  summarizeFontAtlas,
} from './font-studio.util';

function makeSolidPattern(fillTopLeft: boolean, fillBottomRight: boolean): number[] {
  const pixels = new Array<number>(64).fill(255);
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      if (fillTopLeft && x < 4 && y < 4) pixels[y * 8 + x] = 0;
      if (fillBottomRight && x >= 4 && y >= 4) pixels[y * 8 + x] = 0;
    }
  }
  return pixels;
}

describe('font-studio.util', () => {
  it('preserves dakuten, handakuten and small kana as distinct glyphs and abstains on ambiguity', () => {
    const haPixels = makeSolidPattern(true, false);
    const baPixels = makeSolidPattern(true, true);
    const haFp = computeGlyphFingerprint(haPixels, 8, 8);
    const baFp = computeGlyphFingerprint(baPixels, 8, 8);

    expect(hammingDistanceHex(haFp, baFp)).toBeGreaterThan(2);

    const atlas = [
      createFontGlyphSample({
        id: 'g-ha',
        romSha256: 'abc',
        gameProfileId: null,
        character: 'は',
        bitmapWidth: 8,
        bitmapHeight: 8,
        fingerprintHex: haFp,
        reviewState: 'synthetic',
      }),
      createFontGlyphSample({
        id: 'g-ba',
        romSha256: 'abc',
        gameProfileId: null,
        character: 'ば',
        bitmapWidth: 8,
        bitmapHeight: 8,
        fingerprintHex: baFp,
        reviewState: 'synthetic',
      }),
      createFontGlyphSample({
        id: 'g-pa-rejected',
        romSha256: 'abc',
        gameProfileId: null,
        character: 'ぱ',
        bitmapWidth: 8,
        bitmapHeight: 8,
        fingerprintHex: baFp,
        reviewState: 'rejected',
      }),
    ];

    const matchBa = matchGlyphWithAbstention(baFp, atlas);
    expect(matchBa.abstained).toBe(false);
    expect(matchBa.character).toBe('ば');

    // Out-of-distribution fingerprint must abstain instead of forcing a guess
    const blankFp = '0000000000000000';
    const abstained = matchGlyphWithAbstention(blankFp, atlas, 0.1, 2);
    expect(abstained.abstained).toBe(true);
    expect(abstained.character).toBeNull();
  });

  it('round-trips versioned char tables without collapsing dakuten or small kana', () => {
    const raw = exportVersionedCharTable('sha-fire', 'v1.0', {
      '0x01': 'は',
      '0x02': 'ば',
      '0x03': 'ぱ',
      '0x04': 'っ',
    });
    const imported = importVersionedCharTable(raw);
    expect(imported.schemaVersion).toBe(1);
    expect(imported.entries['0x01']).toBe('は');
    expect(imported.entries['0x02']).toBe('ば');
    expect(imported.entries['0x03']).toBe('ぱ');
    expect(imported.entries['0x04']).toBe('っ');

    const summary = summarizeFontAtlas([]);
    expect(summary.holdoutEvaluated).toBe(false);
    expect(summary.accuracyClaimStatus).toBe('not_evaluated_without_reviewed_holdout');
  });
});
