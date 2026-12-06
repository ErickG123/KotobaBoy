import type {
  GameCorpusAnalysis,
  GameCorpusMetrics,
  GameRecommendation,
  GameRecommendationSnapshot,
  RecommendationKnowledgeEstimate,
} from '../models/game-recommendation.model';

export const MAX_GAME_RECOMMENDATION_SNAPSHOT_BYTES = 5 * 1024 * 1024;
const OBJECTIVES = ['vocabulary', 'verbs', 'grammar', 'reading'] as const;
const CHALLENGES = ['gentle', 'balanced', 'stretch'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isCorpus(value: unknown): value is GameCorpusAnalysis {
  if (
    !isRecord(value) ||
    typeof value['gameSha256'] !== 'string' ||
    !/^[a-f\d]{64}$/i.test(value['gameSha256']) ||
    ![
      'totalDialogCount',
      'sampledDialogCount',
      'correctedDialogCount',
      'rawDialogCount',
      'textCharacterCount',
      'sampleLimit',
      'textLimit',
    ].every((key) => isNonNegativeInteger(value[key])) ||
    ![value['periodStart'], value['periodEnd']].every(
      (entry) => entry === null || isNonNegativeInteger(entry),
    ) ||
    typeof value['sampleTruncated'] !== 'boolean' ||
    typeof value['dictionaryVersion'] !== 'string' ||
    typeof value['grammarRulesetVersion'] !== 'string' ||
    !Array.isArray(value['tokens'])
  ) {
    return false;
  }
  return value['tokens'].every(
    (entry) =>
      isRecord(entry) &&
      typeof entry['surface'] === 'string' &&
      typeof entry['dictionaryVersion'] === 'string' &&
      ['startByte', 'endByte', 'startUtf16', 'endUtf16'].every((key) =>
        isNonNegativeInteger(entry[key]),
      ) &&
      isNullableString(entry['lemma']) &&
      isNullableString(entry['reading']) &&
      isNullableString(entry['partOfSpeech']) &&
      isNullableString(entry['conjugationType']) &&
      isNullableString(entry['conjugationForm']) &&
      Array.isArray(entry['grammarHints']) &&
      entry['grammarHints'].every(
        (hint) =>
          isRecord(hint) &&
          typeof hint['ruleId'] === 'string' &&
          typeof hint['descriptionPtBr'] === 'string' &&
          typeof hint['rulesetVersion'] === 'string',
      ) &&
      isNullableString(entry['estimatedJlpt']),
  );
}

function isEstimate(value: unknown): value is RecommendationKnowledgeEstimate {
  if (!isRecord(value) || !isRecord(value['item'])) return false;
  const item = value['item'];
  return (
    typeof item['itemType'] === 'string' &&
    typeof item['lemma'] === 'string' &&
    isNullableString(item['reading']) &&
    isNullableString(item['senseKey']) &&
    typeof value['dimension'] === 'string' &&
    typeof value['status'] === 'string'
  );
}

function isMetrics(value: unknown): value is GameCorpusMetrics {
  if (
    !isRecord(value) ||
    ![
      'tokenCount',
      'distinctSurfaceCount',
      'distinctLemmaCount',
      'kanjiCharacterCount',
      'kanaCharacterCount',
      'jlptUnknownTokenCount',
      'grammarPatternCount',
      'unknownContentTokenCount',
      'eligibleTokenCount',
      'eligibleTypeCount',
    ].every((key) => Number.isSafeInteger(value[key]) && (value[key] as number) >= 0) ||
    ![value['knownTokenCoverage'], value['knownTypeCoverage']].every(
      (entry) =>
        entry === null ||
        (typeof entry === 'number' && Number.isFinite(entry) && entry >= 0 && entry <= 1),
    ) ||
    !Array.isArray(value['unknownContentTokens'])
  ) {
    return false;
  }
  return value['unknownContentTokens'].every(
    (entry) =>
      isRecord(entry) &&
      typeof entry['key'] === 'string' &&
      typeof entry['surface'] === 'string' &&
      typeof entry['lemma'] === 'string' &&
      isNullableString(entry['reading']) &&
      isNonNegativeInteger(entry['count']),
  );
}

function isRecommendation(value: unknown): value is GameRecommendation {
  return (
    isRecord(value) &&
    typeof value['gameSha256'] === 'string' &&
    /^[a-f\d]{64}$/i.test(value['gameSha256']) &&
    OBJECTIVES.some((item) => item === value['objective']) &&
    CHALLENGES.some((item) => item === value['challenge']) &&
    typeof value['score'] === 'number' &&
    Number.isFinite(value['score']) &&
    Array.isArray(value['reasons']) &&
    value['reasons'].every((reason) => typeof reason === 'string')
  );
}

export function parseGameRecommendationSnapshot(json: string): GameRecommendationSnapshot {
  if (new TextEncoder().encode(json).byteLength > MAX_GAME_RECOMMENDATION_SNAPSHOT_BYTES) {
    throw new Error('O snapshot de recomendações excede 5 MiB.');
  }
  const value: unknown = JSON.parse(json);
  if (!isGameRecommendationSnapshot(value)) {
    throw new Error('O snapshot de recomendações é inválido ou usa uma versão incompatível.');
  }
  return value;
}

function isGameRecommendationSnapshot(value: unknown): value is GameRecommendationSnapshot {
  if (
    !isRecord(value) ||
    value['schemaVersion'] !== 1 ||
    value['analysisAlgorithmVersion'] !== 'game-corpus-v1' ||
    value['recommendationAlgorithmVersion'] !== 'game-recommendation-v1' ||
    !isNonNegativeInteger(value['exportedAt']) ||
    !isCorpus(value['corpus']) ||
    !isMetrics(value['metrics']) ||
    !(value['recommendation'] === null || isRecommendation(value['recommendation']))
  ) {
    return false;
  }
  const settings = value['settings'];
  if (
    !isRecord(settings) ||
    !OBJECTIVES.some((item) => item === settings['objective']) ||
    !CHALLENGES.some((item) => item === settings['challenge'])
  ) {
    return false;
  }
  const knowledge = value['knowledge'];
  if (
    knowledge !== null &&
    (!isRecord(knowledge) ||
      typeof knowledge['profileId'] !== 'string' ||
      !Array.isArray(knowledge['estimates']) ||
      !knowledge['estimates'].every(isEstimate))
  ) {
    return false;
  }
  if (
    value['recommendation'] &&
    value['recommendation'].gameSha256 !== value['corpus'].gameSha256
  ) {
    return false;
  }
  return true;
}
