import type { DialogRecord, TranslationMemorySuggestion } from '../models/dialog.model';

const MAX_SOURCE_LENGTH = 200;
const MAX_CANDIDATES = 200;
const MIN_SIMILARITY = 0.72;

function editDistance(left: readonly string[], right: readonly string[]): number {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        (current[rightIndex - 1] ?? leftIndex) + 1,
        (previous[rightIndex] ?? rightIndex) + 1,
        (previous[rightIndex - 1] ?? rightIndex) +
          (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[right.length] ?? right.length;
}

export function findTranslationMemorySuggestions(
  sourceText: string,
  dialogs: readonly DialogRecord[],
  currentDialogId: number,
): TranslationMemorySuggestion[] {
  const source = Array.from(sourceText.normalize('NFC'));
  if (source.length < 2 || source.length > MAX_SOURCE_LENGTH) return [];

  const seen = new Set<string>();
  const suggestions: TranslationMemorySuggestion[] = [];
  for (const dialog of dialogs.slice(0, MAX_CANDIDATES)) {
    if (dialog.id === currentDialogId || dialog.translationRevisions.length === 0) continue;
    const revision = dialog.translationRevisions[0];
    if (!revision) continue;
    const candidate = Array.from(revision.sourceText.normalize('NFC'));
    if (candidate.length < 2 || candidate.length > MAX_SOURCE_LENGTH) continue;
    const key = revision.sourceText.normalize('NFC');
    if (seen.has(key) || key === source.join('')) continue;
    seen.add(key);
    const similarity =
      1 - editDistance(source, candidate) / Math.max(source.length, candidate.length);
    if (similarity < MIN_SIMILARITY) continue;
    suggestions.push({
      sourceText: revision.sourceText,
      naturalText: revision.naturalText,
      revisionId: revision.id,
      similarityPercent: Math.round(similarity * 100),
    });
  }
  return suggestions
    .sort((left, right) => right.similarityPercent - left.similarityPercent)
    .slice(0, 3);
}
