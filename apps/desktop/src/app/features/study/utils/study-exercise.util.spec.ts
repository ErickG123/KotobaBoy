import { describe, expect, it } from 'vitest';
import type {
  StudyExerciseSource,
  StudyExerciseToken,
  StudyGlossaryEntry,
} from '../models/study-card.model';
import {
  createClozeExercise,
  createListeningExercise,
  createKanjiReadingExercise,
  createSentenceBuilderExercise,
  createVocabularyMeaningExercise,
  evaluateExactClozeAnswer,
  isClozeCandidate,
  isKanjiReadingCandidate,
  vocabularyGlossaryEntry,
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

  it('creates exact meaning exercises from the matching user glossary entry', () => {
    const word: StudyExerciseToken = {
      ...token,
      surface: '\u6E96\u5099',
      startUtf16: 5,
      endUtf16: 7,
      lemma: '\u6E96\u5099',
      reading: '\u30B8\u30E5\u30F3\u30D3',
      partOfSpeech: '\u540D\u8A5E',
    };
    const glossary: StudyGlossaryEntry = {
      id: 42,
      gameSha256: source.gameSha256,
      sourceTerm: word.lemma ?? word.surface,
      preferredTranslation: 'prepara\u00e7\u00e3o',
      aliases: ['preparo', 'prepara\u00e7\u00e3o'],
      excludeFromReview: false,
      reading: null,
      note: null,
      updatedAt: 1,
    };
    expect(vocabularyGlossaryEntry(word, [glossary], source.gameSha256)).toEqual(glossary);
    const exercise = createVocabularyMeaningExercise(source.correctedText, word, source, glossary);
    expect(exercise.template.objective).toBe('vocabulary-meaning');
    expect(exercise.template.rubric.acceptedAnswers).toEqual(['prepara\u00e7\u00e3o', 'preparo']);
    expect(exercise.vocabularyGlossary?.id).toBe(42);
    expect(evaluateExactClozeAnswer(' preparo ', exercise.template.rubric.acceptedAnswers)).toBe(
      'correct',
    );
    expect(evaluateExactClozeAnswer('preparar', exercise.template.rubric.acceptedAnswers)).toBe(
      'incorrect',
    );
    expect(
      vocabularyGlossaryEntry(word, [{ ...glossary, excludeFromReview: true }], source.gameSha256),
    ).toBeNull();
    expect(() => createVocabularyMeaningExercise('OCR cru', word, source, glossary)).toThrow(
      'gloss',
    );
  });

  it('creates a deterministic sentence builder from validated Lindera spans', () => {
    const tokens = Array.from(source.correctedText).map((surface, startUtf16) => ({
      ...token,
      surface,
      startUtf16,
      endUtf16: startUtf16 + surface.length,
      lemma: surface,
      reading: null,
      partOfSpeech: surface === 'に' ? '助詞-格助詞' : '名詞-普通名詞',
      conjugationForm: null,
    }));
    const target = tokens.find((item) => item.surface === 'に');
    expect(target).toBeDefined();
    if (!target) throw new Error('particle fixture missing');

    const exercise = createSentenceBuilderExercise(source.correctedText, tokens, target, source);
    const repeated = createSentenceBuilderExercise(source.correctedText, tokens, target, source);
    expect(exercise.template.objective).toBe('sentence-builder');
    expect(exercise.template.rubric.acceptedAnswers).toEqual([source.correctedText]);
    expect(exercise.builderPieces?.map((piece) => piece.id)).toEqual(
      repeated.builderPieces?.map((piece) => piece.id),
    );
    expect(exercise.builderPieces?.map((piece) => piece.text).join('')).not.toBe(
      source.correctedText,
    );
    expect(() => createSentenceBuilderExercise('OCR cru', tokens, target, source)).toThrow(
      'validar',
    );
    const longText = 'に'.repeat(121);
    const longSource = { ...source, correctedText: longText };
    const manyTokens = Array.from({ length: 121 }, (_, startUtf16) => ({
      ...token,
      surface: 'に',
      startUtf16,
      endUtf16: startUtf16 + 1,
    }));
    expect(() =>
      createSentenceBuilderExercise(longText, manyTokens, manyTokens[0], longSource),
    ).toThrow('120');
  });
});
