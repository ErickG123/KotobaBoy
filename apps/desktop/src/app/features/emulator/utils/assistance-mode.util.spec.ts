import type { JapaneseTokenSummary } from '../models/japanese-analysis.model';
import { shouldAutoRevealReading, tokenMatchesAssistanceMode } from './assistance-mode.util';

const token: JapaneseTokenSummary = {
  surface: '明日',
  dictionaryVersion: 'test',
  startByte: 0,
  endByte: 6,
  startUtf16: 0,
  endUtf16: 2,
  lemma: '明日',
  reading: 'あした',
  partOfSpeech: '名詞',
  conjugationType: null,
  conjugationForm: null,
  grammarHints: [],
  estimatedJlpt: null,
};

describe('progressive assistance modes', () => {
  it('keeps manual mode selective and limits assisted reveal to opted-in estimates', () => {
    expect(shouldAutoRevealReading('manual', 4, 'N5', token, true, true)).toBe(false);
    expect(shouldAutoRevealReading('assisted', 2, 'N5', token, false, true)).toBe(false);
    expect(shouldAutoRevealReading('assisted', 2, 'N5', token, true, null)).toBe(false);
    expect(shouldAutoRevealReading('assisted', 2, 'N5', token, true, true)).toBe(true);
    expect(shouldAutoRevealReading('assisted', 1, 'N5', token, true, true)).toBe(false);
  });

  it('shows study/immersion readings by help level and filters JLPT only by sourced labels', () => {
    expect(shouldAutoRevealReading('study', 2, 'N5', token, false, null)).toBe(true);
    expect(shouldAutoRevealReading('immersion', 2, 'N5', token, false, null)).toBe(true);
    expect(tokenMatchesAssistanceMode(token, 'study', 'N5')).toBe(true);
    expect(tokenMatchesAssistanceMode(token, 'jlpt', 'N5')).toBe(false);
    expect(tokenMatchesAssistanceMode({ ...token, estimatedJlpt: 'n4' }, 'jlpt', 'N4')).toBe(true);
    expect(shouldAutoRevealReading('jlpt', 2, 'N4', token, false, null)).toBe(false);
    expect(
      shouldAutoRevealReading('jlpt', 2, 'N4', { ...token, estimatedJlpt: 'N4' }, false, null),
    ).toBe(true);
  });
});
