import { describe, expect, it } from 'vitest';
import {
  dialogueFrameDifference,
  hasDialogueContrast,
  sampleDialogueRegion,
} from './dialogue-detection.util';

function imageData(
  width: number,
  height: number,
  pixel: (x: number, y: number) => number,
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = pixel(x, y);
      const offset = (y * width + x) * 4;
      rgba[offset] = value;
      rgba[offset + 1] = value;
      rgba[offset + 2] = value;
      rgba[offset + 3] = 255;
    }
  }
  return rgba;
}

describe('dialogue detection pixel sampling', () => {
  it('samples a bounded normalized region and recognizes contrast', () => {
    const rgba = imageData(32, 24, (x) => (x < 16 ? 0 : 255));
    const sample = sampleDialogueRegion(rgba, 32, 24, {
      left: 0,
      top: 0,
      width: 1,
      height: 1,
    });

    expect(sample?.luma).toHaveLength(192);
    expect(hasDialogueContrast(sample?.variance ?? 0)).toBe(true);
    expect(
      sampleDialogueRegion(rgba, 32, 24, { left: 0.9, top: 0, width: 0.2, height: 1 }),
    ).toBeNull();
  });

  it('measures zero difference for unchanged samples and ignores a blank region', () => {
    const rgba = imageData(32, 24, () => 24);
    const sample = sampleDialogueRegion(rgba, 32, 24, {
      left: 0,
      top: 0,
      width: 1,
      height: 1,
    });

    if (!sample) throw new Error('Expected pixel sampling for the valid full-frame region.');
    expect(dialogueFrameDifference(sample.luma, sample.luma)).toBe(0);
    expect(hasDialogueContrast(sample.variance)).toBe(false);
  });
});
