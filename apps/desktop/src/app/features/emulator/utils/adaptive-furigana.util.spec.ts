import type { KnowledgeEstimate } from '../../knowledge-map/public-api';
import type { JapaneseTokenSummary } from '../models/japanese-analysis.model';
import { needsAdaptiveFurigana } from './adaptive-furigana.util';

const token: JapaneseTokenSummary = {
  surface: '猫',
  dictionaryVersion: 'test',
  startByte: 0,
  endByte: 3,
  startUtf16: 0,
  endUtf16: 1,
  lemma: '猫',
  reading: 'ねこ',
  partOfSpeech: '名詞',
  conjugationType: null,
  conjugationForm: null,
  grammarHints: [],
  estimatedJlpt: null,
};

function estimate(status: KnowledgeEstimate['status']): KnowledgeEstimate {
  return {
    item: { itemType: 'lexeme', lemma: '猫', reading: 'ねこ', senseKey: null },
    dimension: 'reading',
    status,
    evidenceCount: status === 'unknown' ? 0 : 2,
    correctCount: status === 'consolidated' ? 2 : 0,
    policyVersion: 'qualitative-v1',
  };
}

describe('needsAdaptiveFurigana', () => {
  it('requests assistance for explicitly unknown or studying readings', () => {
    expect(needsAdaptiveFurigana(token, [estimate('unknown')])).toBe(true);
    expect(needsAdaptiveFurigana(token, [estimate('studying')])).toBe(true);
  });

  it('does not automatically reveal a reading assessed as recognized or consolidated', () => {
    expect(needsAdaptiveFurigana(token, [estimate('recognized')])).toBe(false);
    expect(needsAdaptiveFurigana(token, [estimate('consolidated')])).toBe(false);
  });

  it('keeps manual behavior for unmatched lemma, reading, or dimension', () => {
    const unrelated = estimate('consolidated');
    expect(needsAdaptiveFurigana(token, [])).toBeNull();
    expect(needsAdaptiveFurigana(token, [{ ...unrelated, dimension: 'meaning' }])).toBeNull();
    expect(
      needsAdaptiveFurigana(token, [
        { ...unrelated, item: { ...unrelated.item, reading: 'ねこちゃん' } },
      ]),
    ).toBeNull();
  });
});
