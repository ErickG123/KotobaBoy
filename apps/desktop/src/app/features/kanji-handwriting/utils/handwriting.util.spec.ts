import { describe, expect, it } from 'vitest';
import {
  evaluateStrokeAttempt,
  normalizePointerPoint,
  parseKanjiStudySummary,
} from './handwriting.util';

describe('handwriting utilities', () => {
  it('normalizes pointer coordinates across CSS and device-pixel scaling', () => {
    expect(normalizePointerPoint(150, 75, { left: 50, top: 25, width: 200, height: 100 })).toEqual({
      x: 0.5,
      y: 0.5,
    });
    expect(normalizePointerPoint(300, 200, { left: 50, top: 25, width: 200, height: 100 })).toEqual(
      { x: 1, y: 1 },
    );
    expect(normalizePointerPoint(1, 1, { left: 0, top: 0, width: 0, height: 100 })).toBeNull();
  });

  it('recognizes approximate geometry and direction but reports reversed strokes', () => {
    const reference = [
      [
        { x: 0.2, y: 0.1 },
        { x: 0.2, y: 0.5 },
        { x: 0.2, y: 0.9 },
      ],
    ];
    const correct = [
      [
        { x: 0.21, y: 0.1 },
        { x: 0.21, y: 0.5 },
        { x: 0.21, y: 0.9 },
      ],
    ];
    const reversed = [[...correct[0]!].reverse()];
    expect(evaluateStrokeAttempt(reference, correct).status).toBe('approximate-match');
    expect(evaluateStrokeAttempt(reference, reversed).status).toBe('needs-practice');
    expect(evaluateStrokeAttempt(reference, []).status).toBe('incomplete');
  });

  it('keeps missing dictionary details empty and only exposes Japanese/Portuguese fields', () => {
    expect(parseKanjiStudySummary(null)).toEqual({ readings: [], meaningsPt: [] });
    expect(
      parseKanjiStudySummary({
        readingMeaning: {
          groups: [
            {
              readings: [
                { type: 'ja_kun', value: '-ひ' },
                { type: 'pinyin', value: 'ri4' },
              ],
              meanings: [
                { lang: 'pt', value: 'dia' },
                { lang: 'en', value: 'day' },
              ],
            },
          ],
        },
      }),
    ).toEqual({ readings: ['ひ'], meaningsPt: ['dia'] });
  });
});
