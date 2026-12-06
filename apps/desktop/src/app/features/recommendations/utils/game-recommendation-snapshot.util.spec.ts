import { describe, expect, it } from 'vitest';
import { createGameRecommendationSnapshot } from './game-recommendation.util';
import { parseGameRecommendationSnapshot } from './game-recommendation-snapshot.util';
import type { GameCorpusAnalysis } from '../models/game-recommendation.model';

const corpus: GameCorpusAnalysis = {
  gameSha256: 'a'.repeat(64),
  totalDialogCount: 1,
  sampledDialogCount: 1,
  correctedDialogCount: 1,
  rawDialogCount: 0,
  textCharacterCount: 1,
  periodStart: 1,
  periodEnd: 1,
  sampleLimit: 100,
  textLimit: 20_000,
  sampleTruncated: false,
  dictionaryVersion: 'ipadic-test',
  grammarRulesetVersion: 'grammar-test',
  tokens: [
    {
      surface: '橋',
      dictionaryVersion: 'ipadic-test',
      startByte: 0,
      endByte: 3,
      startUtf16: 0,
      endUtf16: 1,
      lemma: '橋',
      reading: 'ハシ',
      partOfSpeech: '名詞,一般',
      conjugationType: null,
      conjugationForm: null,
      grammarHints: [],
      estimatedJlpt: null,
    },
  ],
};

const snapshot = createGameRecommendationSnapshot(
  corpus,
  null,
  null,
  'vocabulary',
  'balanced',
  1_234,
);

describe('parseGameRecommendationSnapshot', () => {
  it('accepts a valid versioned snapshot without changing its contents', () => {
    expect(parseGameRecommendationSnapshot(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('rejects malformed and unsupported snapshots', () => {
    expect(() => parseGameRecommendationSnapshot('{')).toThrow();
    expect(() =>
      parseGameRecommendationSnapshot(JSON.stringify({ ...snapshot, schemaVersion: 2 })),
    ).toThrow(/inválido|incompatível/);
  });

  it('rejects a recommendation attached to a different corpus', () => {
    const invalid = {
      ...snapshot,
      recommendation: snapshot.recommendation
        ? { ...snapshot.recommendation, gameSha256: 'b'.repeat(64) }
        : {
            gameSha256: 'b'.repeat(64),
            objective: 'vocabulary',
            challenge: 'balanced',
            score: 1,
            reasons: [],
          },
    };
    expect(() => parseGameRecommendationSnapshot(JSON.stringify(invalid))).toThrow(
      /inválido|incompatível/,
    );
  });

  it('rejects snapshots beyond the import bound', () => {
    expect(() => parseGameRecommendationSnapshot(' '.repeat(5 * 1024 * 1024 + 1))).toThrow(/5 MiB/);
  });
});
