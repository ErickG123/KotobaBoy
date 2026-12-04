import type { JapaneseTokenSummary } from '../models/japanese-analysis.model';
import type { OverlayTextSegment } from '../models/overlay.model';

export function segmentOverlaySource(
  sourceText: string,
  tokens: readonly JapaneseTokenSummary[],
): OverlayTextSegment[] {
  const orderedTokens = [...tokens].sort((left, right) => left.startUtf16 - right.startUtf16);
  const segments: OverlayTextSegment[] = [];
  let cursor = 0;

  for (const token of orderedTokens) {
    const start = token.startUtf16;
    const end = token.endUtf16;
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < cursor ||
      end <= start ||
      end > sourceText.length ||
      sourceText.slice(start, end) !== token.surface
    ) {
      continue;
    }

    if (start > cursor)
      segments.push({ text: sourceText.slice(cursor, start), reading: null, tooltip: null });
    const reading = token.reading?.trim() || null;
    const details = [
      `表記: ${token.surface}`,
      reading ? `読み: ${reading}` : null,
      token.lemma ? `辞書形: ${token.lemma}` : null,
      token.partOfSpeech ? `品詞: ${token.partOfSpeech}` : null,
    ].filter((detail): detail is string => detail !== null);
    segments.push({
      text: token.surface,
      reading,
      tooltip: details.length > 1 ? details.join('\n') : null,
    });
    cursor = end;
  }

  if (cursor < sourceText.length) {
    segments.push({ text: sourceText.slice(cursor), reading: null, tooltip: null });
  }
  if (segments.length === 0 && sourceText.length > 0) {
    segments.push({ text: sourceText, reading: null, tooltip: null });
  }
  return segments;
}
