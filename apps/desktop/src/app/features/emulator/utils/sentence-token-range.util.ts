const SENTENCE_END = /[。！？!?]/u;

export function sentenceTokenIndexes(
  tokens: readonly { surface: string }[],
  selectedIndex: number,
): number[] {
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= tokens.length) {
    return [];
  }

  let start = 0;
  const ranges: Array<{ start: number; end: number }> = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const surface = tokens[index]?.surface ?? '';
    if (SENTENCE_END.test(surface) || surface.includes('\n')) {
      ranges.push({ start, end: index + 1 });
      start = index + 1;
    }
  }
  if (start < tokens.length) ranges.push({ start, end: tokens.length });

  const range = ranges.find(
    ({ start: rangeStart, end }) => selectedIndex >= rangeStart && selectedIndex < end,
  );
  return range
    ? Array.from({ length: range.end - range.start }, (_, offset) => range.start + offset)
    : [];
}
