import { sentenceTokenIndexes } from './sentence-token-range.util';

describe('sentenceTokenIndexes', () => {
  const tokens = ['今日', 'は', '雨', '。', '明日', 'は', '晴れ', '！'].map((surface) => ({
    surface,
  }));

  it('returns the Japanese sentence containing the selected token', () => {
    expect(sentenceTokenIndexes(tokens, 1)).toEqual([0, 1, 2, 3]);
    expect(sentenceTokenIndexes(tokens, 6)).toEqual([4, 5, 6, 7]);
  });

  it('keeps a trailing unterminated sentence and respects line breaks', () => {
    expect(sentenceTokenIndexes([{ surface: '猫' }, { surface: 'です' }], 1)).toEqual([0, 1]);
    expect(
      sentenceTokenIndexes([{ surface: '一行目\n' }, { surface: '二行目' }, { surface: '。' }], 1),
    ).toEqual([1, 2]);
  });

  it('returns an empty range for missing or invalid selection', () => {
    expect(sentenceTokenIndexes(tokens, -1)).toEqual([]);
    expect(sentenceTokenIndexes(tokens, 1.2)).toEqual([]);
    expect(sentenceTokenIndexes(tokens, tokens.length)).toEqual([]);
    expect(sentenceTokenIndexes([], 0)).toEqual([]);
  });
});
