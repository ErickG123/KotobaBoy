import type {
  ChallengeBand,
  GameCorpusAnalysis,
  GameCorpusMetrics,
  GameRecommendation,
  GameRecommendationSnapshot,
  LearningObjective,
  RecommendationKnowledgeEstimate,
} from '../models/game-recommendation.model';

function isContentToken(partOfSpeech: string | null): boolean {
  if (!partOfSpeech) return false;
  return /^(名詞|動詞|形容詞|副詞)/u.test(partOfSpeech);
}

function isKanji(character: string): boolean {
  return /\p{Script=Han}/u.test(character);
}

function isKana(character: string): boolean {
  return /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(character);
}

function compareStableText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function calculateCorpusMetrics(
  corpus: GameCorpusAnalysis,
  estimates: RecommendationKnowledgeEstimate[] | null,
): GameCorpusMetrics {
  const surfaceCounts = new Map<string, number>();
  const lemmaCounts = new Map<string, number>();
  const eligible = new Map<
    string,
    { surface: string; lemma: string; reading: string | null; known: boolean; count: number }
  >();
  let kanjiCharacterCount = 0;
  let kanaCharacterCount = 0;
  let grammarPatternCount = 0;
  let jlptUnknownTokenCount = 0;
  let unknownContentTokenCount = 0;

  for (const token of corpus.tokens) {
    surfaceCounts.set(token.surface, (surfaceCounts.get(token.surface) ?? 0) + 1);
    if (token.estimatedJlpt === null) jlptUnknownTokenCount += 1;
    grammarPatternCount += token.grammarHints.length;
    for (const character of token.surface) {
      if (isKanji(character)) kanjiCharacterCount += 1;
      else if (isKana(character)) kanaCharacterCount += 1;
    }
    if (!isContentToken(token.partOfSpeech)) continue;
    const lemma = token.lemma?.trim();
    if (!lemma) continue;
    const reading = token.reading?.trim() || null;
    const key = `${lemma}\u0000${reading ?? ''}`;
    lemmaCounts.set(key, (lemmaCounts.get(key) ?? 0) + 1);

    if (!estimates) continue;
    const matching = estimates.filter(
      (estimate) =>
        estimate.item.itemType === 'lexeme' &&
        estimate.dimension === 'meaning' &&
        estimate.item.lemma === lemma &&
        (estimate.item.reading ?? null) === reading,
    );
    const senseKeys = new Set(matching.map((estimate) => estimate.item.senseKey ?? ''));
    if (senseKeys.size > 1) continue;
    const known = matching.some(
      (estimate) => estimate.status === 'recognized' || estimate.status === 'consolidated',
    );
    if (!known) unknownContentTokenCount += 1;
    const prior = eligible.get(key);
    if (prior) prior.count += 1;
    else eligible.set(key, { surface: token.surface, lemma, reading, known, count: 1 });
  }

  const eligibleItems = [...eligible.values()];
  const knownTokenCount = eligibleItems.reduce(
    (sum, item) => sum + (item.known ? item.count : 0),
    0,
  );
  const eligibleTokenCount = eligibleItems.reduce((sum, item) => sum + item.count, 0);
  const knownTypeCount = eligibleItems.filter((item) => item.known).length;
  const unknownContentTokens = eligibleItems
    .filter((item) => !item.known)
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.lemma.localeCompare(b.lemma) ||
        (a.reading ?? '').localeCompare(b.reading ?? ''),
    )
    .slice(0, 20)
    .map((item) => ({
      key: `${item.lemma}\u0000${item.reading ?? ''}`,
      surface: item.surface,
      lemma: item.lemma,
      reading: item.reading,
      count: item.count,
    }));

  return {
    tokenCount: corpus.tokens.length,
    distinctSurfaceCount: surfaceCounts.size,
    distinctLemmaCount: lemmaCounts.size,
    kanjiCharacterCount,
    kanaCharacterCount,
    jlptUnknownTokenCount,
    grammarPatternCount,
    unknownContentTokenCount,
    unknownContentTokens,
    knownTokenCoverage: eligibleTokenCount > 0 ? knownTokenCount / eligibleTokenCount : null,
    knownTypeCoverage: eligibleItems.length > 0 ? knownTypeCount / eligibleItems.length : null,
    eligibleTokenCount,
    eligibleTypeCount: eligibleItems.length,
  };
}

export function rankGameRecommendations(
  candidates: Array<{ gameSha256: string; metrics: GameCorpusMetrics }>,
  objective: LearningObjective,
  challenge: ChallengeBand,
): GameRecommendation[] {
  return candidates
    .filter((candidate) => candidate.metrics.tokenCount > 0)
    .map(({ gameSha256, metrics }) => {
      const unknownRate =
        metrics.knownTokenCoverage === null ? 0.5 : 1 - metrics.knownTokenCoverage;
      const complexity = Math.min(
        1,
        (metrics.kanjiCharacterCount + metrics.grammarPatternCount) /
          Math.max(1, metrics.tokenCount),
      );
      const target =
        objective === 'grammar'
          ? metrics.grammarPatternCount / Math.max(1, metrics.tokenCount)
          : objective === 'verbs'
            ? metrics.distinctLemmaCount / Math.max(1, metrics.tokenCount)
            : objective === 'reading'
              ? metrics.kanjiCharacterCount /
                Math.max(1, metrics.kanjiCharacterCount + metrics.kanaCharacterCount)
              : metrics.knownTokenCoverage === null
                ? metrics.distinctLemmaCount / Math.max(1, metrics.tokenCount)
                : metrics.unknownContentTokenCount / Math.max(1, metrics.tokenCount);
      const challengeFit =
        challenge === 'gentle'
          ? 1 - unknownRate
          : challenge === 'stretch'
            ? unknownRate
            : 1 - Math.abs(0.5 - unknownRate);
      const score =
        Math.round((0.65 * target + 0.25 * challengeFit + 0.1 * complexity) * 1000) / 1000;
      const reasons = [
        objective === 'grammar'
          ? `${metrics.grammarPatternCount} ocorrências de padrões gramaticais identificadas.`
          : objective === 'verbs'
            ? `${metrics.distinctLemmaCount} pares lema-leitura aparecem na amostra analisada.`
            : objective === 'reading'
              ? `${metrics.kanjiCharacterCount} caracteres kanji e ${metrics.kanaCharacterCount} kana na amostra.`
              : metrics.knownTokenCoverage === null
                ? `${metrics.distinctLemmaCount} pares lema-leitura distintos na amostra.`
                : `${metrics.unknownContentTokenCount} ocorrências lexicais sem domínio confirmado no perfil.`,
      ];
      if (metrics.knownTokenCoverage !== null) {
        reasons.push(
          `Desafio estimado pela cobertura de evidências: ${Math.round(metrics.knownTokenCoverage * 100)}% dos tokens elegíveis marcados como reconhecidos ou consolidados.`,
        );
      } else {
        reasons.push(
          'Sem evidências pessoais comparáveis; desafio calculado apenas por características linguísticas da amostra.',
        );
      }
      return { gameSha256, objective, challenge, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.gameSha256.localeCompare(b.gameSha256));
}

export function createGameRecommendationSnapshot(
  corpus: GameCorpusAnalysis,
  profileId: string | null,
  estimates: RecommendationKnowledgeEstimate[] | null,
  objective: LearningObjective,
  challenge: ChallengeBand,
  exportedAt: number,
): GameRecommendationSnapshot {
  const relevantEstimates =
    profileId && estimates ? selectRelevantKnowledgeEstimates(corpus, estimates) : null;
  const metrics = calculateCorpusMetrics(corpus, relevantEstimates?.estimates ?? null);
  const recommendation =
    rankGameRecommendations(
      [{ gameSha256: corpus.gameSha256, metrics }],
      objective,
      challenge,
    )[0] ?? null;

  return {
    schemaVersion: 1,
    analysisAlgorithmVersion: 'game-corpus-v1',
    recommendationAlgorithmVersion: 'game-recommendation-v1',
    exportedAt,
    corpus,
    knowledge:
      relevantEstimates && profileId ? { profileId, estimates: relevantEstimates.estimates } : null,
    settings: { objective, challenge },
    metrics,
    recommendation,
  };
}

function selectRelevantKnowledgeEstimates(
  corpus: GameCorpusAnalysis,
  estimates: RecommendationKnowledgeEstimate[],
): { estimates: RecommendationKnowledgeEstimate[] } {
  const corpusItems = new Set(
    corpus.tokens
      .filter((token) => isContentToken(token.partOfSpeech) && !!token.lemma?.trim())
      .map((token) => `${token.lemma?.trim() ?? ''}\u0000${token.reading?.trim() ?? ''}`),
  );
  const relevant = estimates
    .filter(
      (estimate) =>
        estimate.item.itemType === 'lexeme' &&
        estimate.dimension === 'meaning' &&
        corpusItems.has(`${estimate.item.lemma}\u0000${estimate.item.reading?.trim() ?? ''}`),
    )
    .map((estimate) => ({
      item: { ...estimate.item, reading: estimate.item.reading?.trim() || null },
      dimension: estimate.dimension,
      status: estimate.status,
    }))
    .sort(
      (left, right) =>
        compareStableText(left.item.lemma, right.item.lemma) ||
        compareStableText(left.item.reading ?? '', right.item.reading ?? '') ||
        compareStableText(left.item.senseKey ?? '', right.item.senseKey ?? '') ||
        compareStableText(left.status, right.status),
    );
  return { estimates: relevant };
}
