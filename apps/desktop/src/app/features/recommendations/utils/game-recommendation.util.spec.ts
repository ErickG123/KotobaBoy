import { describe, expect, it } from 'vitest';
import type {
  GameCorpusAnalysis,
  GameCorpusMetrics,
  RecommendationKnowledgeEstimate,
} from '../models/game-recommendation.model';
import { calculateCorpusMetrics, rankGameRecommendations } from './game-recommendation.util';

function corpus(tokens: GameCorpusAnalysis['tokens']): GameCorpusAnalysis {
  return {
    gameSha256: 'a'.repeat(64),
    totalDialogCount: 2,
    sampledDialogCount: 2,
    correctedDialogCount: 1,
    rawDialogCount: 1,
    textCharacterCount: 20,
    periodStart: 1,
    periodEnd: 2,
    sampleLimit: 100,
    textLimit: 20_000,
    sampleTruncated: false,
    dictionaryVersion: 'ipadic-test',
    grammarRulesetVersion: 'grammar-test',
    tokens,
  };
}

function token(
  surface: string,
  lemma: string,
  reading: string,
  pos = '名詞,一般',
): GameCorpusAnalysis['tokens'][number] {
  return {
    surface,
    lemma,
    reading,
    partOfSpeech: pos,
    dictionaryVersion: 'ipadic-test',
    startByte: 0,
    endByte: surface.length,
    startUtf16: 0,
    endUtf16: surface.length,
    conjugationType: null,
    conjugationForm: null,
    grammarHints: [],
    estimatedJlpt: null,
  };
}

function estimate(
  lemma: string,
  reading: string,
  senseKey: string | null,
  status: string,
): RecommendationKnowledgeEstimate {
  return {
    item: { itemType: 'lexeme', lemma, reading, senseKey },
    dimension: 'meaning',
    status,
  };
}

describe('game recommendation metrics', () => {
  it('uses actual corrected-analysis tokens and keeps JLPT unknown explicit', () => {
    const metrics = calculateCorpusMetrics(
      corpus([token('橋', '橋', 'ハシ'), token('箸', '箸', 'ハシ'), token('橋', '橋', 'ハシ')]),
      null,
    );
    expect(metrics.tokenCount).toBe(3);
    expect(metrics.distinctSurfaceCount).toBe(2);
    expect(metrics.distinctLemmaCount).toBe(2);
    expect(metrics.kanjiCharacterCount).toBe(3);
    expect(metrics.jlptUnknownTokenCount).toBe(3);
    expect(metrics.knownTokenCoverage).toBeNull();
  });

  it('matches reading and sense evidence and reports zero denominator as unavailable', () => {
    const matched = calculateCorpusMetrics(corpus([token('橋', '橋', 'ハシ')]), [
      estimate('橋', 'ハシ', null, 'recognized'),
    ]);
    expect(matched.knownTokenCoverage).toBe(1);
    const ambiguous = calculateCorpusMetrics(corpus([token('橋', '橋', 'ハシ')]), [
      estimate('橋', 'ハシ', 'sense-a', 'recognized'),
      estimate('橋', 'ハシ', 'sense-b', 'unknown'),
    ]);
    expect(ambiguous.knownTokenCoverage).toBeNull();
    const empty = calculateCorpusMetrics(corpus([token('は', 'は', 'ハ', '助詞,係助詞')]), []);
    expect(empty.eligibleTokenCount).toBe(0);
    expect(empty.knownTypeCoverage).toBeNull();
  });

  it('ranks only analyzed candidates with a stable SHA tie break', () => {
    const metrics: GameCorpusMetrics = {
      tokenCount: 10,
      distinctSurfaceCount: 5,
      distinctLemmaCount: 4,
      kanjiCharacterCount: 5,
      kanaCharacterCount: 8,
      jlptUnknownTokenCount: 10,
      grammarPatternCount: 2,
      unknownContentTokenCount: 5,
      unknownContentTokens: [],
      knownTokenCoverage: 0.5,
      knownTypeCoverage: 0.5,
      eligibleTokenCount: 10,
      eligibleTypeCount: 4,
    };
    const result = rankGameRecommendations(
      [
        { gameSha256: 'b'.repeat(64), metrics },
        { gameSha256: 'a'.repeat(64), metrics },
      ],
      'vocabulary',
      'balanced',
    );
    expect(result.map((item) => item.gameSha256)).toEqual(['a'.repeat(64), 'b'.repeat(64)]);
  });
});
