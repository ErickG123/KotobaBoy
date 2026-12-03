import type { GrammarDisplaySegment, GrammarMatch } from '../models/grammar.model';

export function buildGrammarDisplaySegments(
  source: string,
  matches: GrammarMatch[],
): GrammarDisplaySegment[] {
  const ordered = [...matches]
    .sort((left, right) => left.span.startUtf16 - right.span.startUtf16)
    .filter(
      (match, index, list) =>
        index === 0 || match.span.startUtf16 >= list[index - 1]!.span.endUtf16,
    );
  const segments: GrammarDisplaySegment[] = [];
  let cursor = 0;
  for (const match of ordered) {
    const start = match.span.startUtf16;
    const end = match.span.endUtf16;
    if (start < cursor || end > source.length || end <= start) continue;
    if (start > cursor) segments.push({ text: source.slice(cursor, start), highlighted: false });
    segments.push({ text: source.slice(start, end), highlighted: true });
    cursor = end;
  }
  if (cursor < source.length) segments.push({ text: source.slice(cursor), highlighted: false });
  return segments.length ? segments : [{ text: source, highlighted: false }];
}
