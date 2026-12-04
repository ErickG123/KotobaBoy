import { describe, expect, it } from 'vitest';
import type { OcrPreprocessing } from '../../../shared/models/ocr-image.model';
import { ocrImageOptions, preprocessOcrPixels } from './ocr-image.util';

describe('OCR image preprocessing', () => {
  it('keeps original as the default and maps nearest-neighbor scale options', () => {
    expect(ocrImageOptions('original')).toEqual({ scale: 1, filter: 'none' });
    expect(
      (['nearest-2x', 'nearest-4x', 'nearest-6x'] as OcrPreprocessing[]).map(ocrImageOptions),
    ).toEqual([
      { scale: 2, filter: 'none' },
      { scale: 4, filter: 'none' },
      { scale: 6, filter: 'none' },
    ]);
    expect(ocrImageOptions('gray-contrast-4x')).toEqual({ scale: 4, filter: 'gray-contrast' });
    expect(ocrImageOptions('threshold-4x')).toEqual({ scale: 4, filter: 'threshold' });
  });

  it('applies grayscale contrast and threshold while preserving alpha', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 77, 20, 20, 20, 123]);
    preprocessOcrPixels(pixels, 'gray-contrast');
    expect(pixels[0]).toBe(pixels[1]);
    expect(pixels[1]).toBe(pixels[2]);
    expect(pixels[3]).toBe(77);
    const thresholded = new Uint8ClampedArray([220, 220, 220, 255, 30, 30, 30, 255]);
    preprocessOcrPixels(thresholded, 'threshold');
    expect([...thresholded]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
  });
});
