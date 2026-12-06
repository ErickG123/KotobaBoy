import { describe, expect, it } from 'vitest';
import type { DialogRecord } from '../models/dialog.model';
import { findTranslationMemorySuggestions } from './translation-memory.util';

function dialog(id: number, sourceText: string, naturalText: string): DialogRecord {
  return {
    id,
    gameSha256: 'a'.repeat(64),
    sessionId: 'session',
    rawText: sourceText,
    correctedText: null,
    ocrModel: null,
    cropSha256: null,
    roiX: null,
    roiY: null,
    roiWidth: null,
    roiHeight: null,
    frameWidth: null,
    frameHeight: null,
    frameSequence: null,
    preprocessing: null,
    ocrElapsedMs: null,
    capturedAt: id,
    translations: [],
    translationRevisions: [
      {
        id,
        sourceText,
        context: '',
        naturalText,
        literalText: null,
        explanationText: null,
        restoredFromId: null,
        reviewedAt: id,
      },
    ],
  };
}

describe('translation memory suggestions', () => {
  it('suggests similar reviewed source without changing the target text', () => {
    const suggestions = findTranslationMemorySuggestions(
      '猫がいる。',
      [dialog(1, '猫がいた。', 'Havia um gato.')],
      2,
    );
    expect(suggestions).toEqual([
      {
        sourceText: '猫がいた。',
        naturalText: 'Havia um gato.',
        revisionId: 1,
        similarityPercent: 80,
      },
    ]);
  });

  it('keeps punctuation and semantic text in matching, and ignores unreviewed entries', () => {
    expect(
      findTranslationMemorySuggestions(
        '猫がいる。',
        [
          dialog(1, '猫がいる！', 'Há um gato!'),
          { ...dialog(2, '猫がいる', 'unreviewed'), translationRevisions: [] },
        ],
        3,
      ),
    ).toHaveLength(1);
    expect(
      findTranslationMemorySuggestions('猫がいる。', [dialog(1, '犬を見た。', 'Vi um cão.')], 2),
    ).toEqual([]);
  });

  it('does not suggest an exact source as an approximate match', () => {
    expect(
      findTranslationMemorySuggestions('猫がいる。', [dialog(1, '猫がいる。', 'Há um gato.')], 2),
    ).toEqual([]);
  });
});
