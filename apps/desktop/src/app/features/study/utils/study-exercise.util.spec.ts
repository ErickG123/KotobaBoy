import { describe, expect, it } from 'vitest';
import type { StudyExerciseSource, StudyExerciseToken } from '../models/study-card.model';
import {
  createClozeExercise,
  createListeningExercise,
  createKanjiReadingExercise,
  evaluateExactClozeAnswer,
  isClozeCandidate,
  isKanjiReadingCandidate,
} from './study-exercise.util';

const source: StudyExerciseSource = {
  dialogId: 9,
  gameSha256: 'a'.repeat(64),
  correctedText: '明日までに準備しとく。',
};

const token: StudyExerciseToken = {
  surface: 'に',
  startUtf16: 4,
  endUtf16: 5,
  lemma: 'に',
  reading: 'ニ',
  partOfSpeech: '助詞-格助詞',
  conjugationForm: null,
  dictionaryVersion: 'embedded-ipadic',
};

describe('study exercise generation', () => {
  it('generates a source-linked cloze from a corrected sentence and preserves difficulty as unknown', () => {
    const exercise = createClozeExercise(source.correctedText, token, source);
    expect(exercise.prompt).toBe('明日まで＿＿＿準備しとく。');
    expect(exercise.template.objective).toBe('particle-cloze');
    expect(exercise.template.difficulty).toBe('unknown');
    expect(exercise.template.rubric.acceptedAnswers).toEqual(['に']);
    expect(exercise.template.source).toEqual(source);
  });

  it('rejects raw/mismatched text, invalid offsets, and non-particle/non-inflected tokens', () => {
    expect(() => createClozeExercise('OCR cru', token, source)).toThrow('validar');
    expect(() =>
      createClozeExercise(source.correctedText, { ...token, startUtf16: 0 }, source),
    ).toThrow('validar');
    expect(
      isClozeCandidate({ ...token, partOfSpeech: '名詞-普通名詞', conjugationForm: null }),
    ).toBe(false);
  });

  it('uses exact answers after NFC and outside trim without semantic rewrites', () => {
    expect(evaluateExactClozeAnswer(' に ', ['に'])).toBe('correct');
    expect(evaluateExactClozeAnswer('が', ['に'])).toBe('incorrect');
    expect(evaluateExactClozeAnswer('行かない', ['行く'])).toBe('incorrect');
    expect(evaluateExactClozeAnswer('   ', ['に'])).toBe('empty');
    expect(evaluateExactClozeAnswer('か\u3099', ['が'])).toBe('correct');
  });

  it('creates kanji reading exercises with dictionary-backed kana script alternatives', () => {
    const kanjiToken: StudyExerciseToken = {
      ...token,
      surface: '準備',
      startUtf16: 5,
      endUtf16: 7,
      lemma: '準備',
      reading: 'ジュンビ',
      partOfSpeech: '名詞-普通名詞',
      conjugationForm: null,
    };
    expect(isKanjiReadingCandidate(kanjiToken)).toBe(true);
    const exercise = createKanjiReadingExercise(source.correctedText, kanjiToken, source);
    expect(exercise.template.objective).toBe('kanji-reading');
    expect(exercise.template.rubric.acceptedAnswers).toEqual(['ジュンビ', 'じゅんび']);
    expect(evaluateExactClozeAnswer('じゅんび', exercise.template.rubric.acceptedAnswers)).toBe(
      'correct',
    );
    expect(isKanjiReadingCandidate({ ...kanjiToken, surface: 'ひらがな', reading: null })).toBe(
      false,
    );
    expect(() =>
      createKanjiReadingExercise(source.correctedText, { ...kanjiToken, startUtf16: 4 }, source),
    ).toThrow('validar');
  });

  it('creates a listening challenge without exposing the target text in its prompt', () => {
    const listeningToken: StudyExerciseToken = {
      ...token,
      surface: '準備',
      startUtf16: 5,
      endUtf16: 7,
      lemma: '準備',
      reading: 'ジュンビ',
      partOfSpeech: '名詞-普通名詞',
      conjugationForm: null,
    };
    const exercise = createListeningExercise(source.correctedText, listeningToken, source);
    expect(exercise.template.objective).toBe('audio-listening');
    expect(exercise.prompt).not.toContain(listeningToken.surface);
    expect(exercise.template.rubric.acceptedAnswers).toEqual(['ジュンビ', 'じゅんび']);
    expect(() => createListeningExercise('OCR cru', listeningToken, source)).toThrow('validar');
  });
});
