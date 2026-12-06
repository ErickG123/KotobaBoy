import type { KnowledgeEstimate } from '../../knowledge-map/public-api';
import type { JapaneseTokenSummary } from '../models/japanese-analysis.model';

export function needsAdaptiveFurigana(
  token: JapaneseTokenSummary,
  estimates: readonly KnowledgeEstimate[],
): boolean | null {
  const lemma = token.lemma || token.surface;
  const matchingReadings = estimates.filter(
    (estimate) =>
      estimate.dimension === 'reading' &&
      estimate.item.itemType === 'lexeme' &&
      estimate.item.lemma === lemma &&
      estimate.item.reading === token.reading,
  );
  if (!matchingReadings.length) return null;
  return matchingReadings.some(
    (estimate) => estimate.status === 'unknown' || estimate.status === 'studying',
  );
}
