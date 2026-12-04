import { describe, expect, it } from 'vitest';
import type { JapaneseTokenSummary } from '../models/japanese-analysis.model';
import { segmentOverlaySource } from './overlay-text-segments.util';

function token(
  surface: string,
  startUtf16: number,
  endUtf16: number,
  reading: string | null = null,
): JapaneseTokenSummary {
  return {
    surface,
    dictionaryVersion: 'test',
    startByte: 0,
    endByte: 0,
    startUtf16,
    endUtf16,
    lemma: '読む',
    reading,
    partOfSpeech: '動詞',
    conjugationType: null,
    conjugationForm: null,
    grammarHints: [],
    estimatedJlpt: null,
  };
}

describe('segmentOverlaySource', () => {
  it('preserves all text and enriches only exact token spans', () => {
    const segments = segmentOverlaySource('𠮷田さんは読む。', [
      token('読む', 6, 8, 'ヨム'),
      token('𠮷田', 0, 3, 'ヨシダ'),
    ]);

    expect(segments.map((segment) => segment.text).join('')).toBe('𠮷田さんは読む。');
    expect(segments).toContainEqual({
      text: '読む',
      reading: 'ヨム',
      tooltip: '表記: 読む\n読み: ヨム\n辞書形: 読む\n品詞: 動詞',
    });
    expect(segments.find((segment) => segment.text === '𠮷田')?.reading).toBe('ヨシダ');
  });

  it('ignores stale, overlapping, and out-of-range token spans without losing source text', () => {
    const segments = segmentOverlaySource('かな漢字', [
      token('漢字', 2, 4, 'かんじ'),
      token('かな', 0, 2),
      token('かな', 0, 2, 'カナ'),
      token('字', 4, 9, 'じ'),
    ]);

    expect(segments.map((segment) => segment.text).join('')).toBe('かな漢字');
    expect(segments.filter((segment) => segment.reading !== null)).toHaveLength(1);
  });
});
