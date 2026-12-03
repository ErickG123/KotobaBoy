import type {
  KanjiStudySummary,
  NormalizedStrokePoint,
  StrokeFeedback,
} from '../models/kanji-stroke.model';

type ClientRectLike = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

export function normalizePointerPoint(
  clientX: number,
  clientY: number,
  rect: ClientRectLike,
): NormalizedStrokePoint | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
  };
}

function distance(left: NormalizedStrokePoint, right: NormalizedStrokePoint): number {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function directedDistance(
  source: NormalizedStrokePoint[],
  target: NormalizedStrokePoint[],
): number {
  return Math.max(
    ...source.map((point) => Math.min(...target.map((candidate) => distance(point, candidate)))),
  );
}

function geometryDistance(
  expected: NormalizedStrokePoint[],
  actual: NormalizedStrokePoint[],
): number {
  return Math.max(directedDistance(expected, actual), directedDistance(actual, expected));
}

export function evaluateStrokeAttempt(
  reference: NormalizedStrokePoint[][],
  attempt: NormalizedStrokePoint[][],
  tolerance = 0.12,
): StrokeFeedback {
  if (!reference.length) {
    return {
      status: 'unknown',
      expectedStrokeCount: 0,
      drawnStrokeCount: attempt.length,
      approximateMatchCount: 0,
      tolerance,
      message: 'Dados de ordem de traços indisponíveis.',
    };
  }
  if (attempt.length !== reference.length || attempt.some((stroke) => stroke.length < 2)) {
    return {
      status: 'incomplete',
      expectedStrokeCount: reference.length,
      drawnStrokeCount: attempt.length,
      approximateMatchCount: 0,
      tolerance,
      message: `Esta referência tem ${reference.length} traços; o desenho tem ${attempt.length}.`,
    };
  }
  let matches = 0;
  for (let index = 0; index < reference.length; index += 1) {
    const expected = reference[index] ?? [];
    const actual = attempt[index] ?? [];
    const endpointsMatch =
      distance(expected[0] ?? { x: 0, y: 0 }, actual[0] ?? { x: 1, y: 1 }) <= tolerance * 1.5 &&
      distance(expected.at(-1) ?? { x: 0, y: 0 }, actual.at(-1) ?? { x: 1, y: 1 }) <=
        tolerance * 1.5;
    if (endpointsMatch && geometryDistance(expected, actual) <= tolerance) matches += 1;
  }
  const matched = matches === reference.length;
  return {
    status: matched ? 'approximate-match' : 'needs-practice',
    expectedStrokeCount: reference.length,
    drawnStrokeCount: attempt.length,
    approximateMatchCount: matches,
    tolerance,
    message: matched
      ? 'Traços e direção estão próximos da referência. Isso é uma comparação geométrica aproximada, não certificação de caligrafia.'
      : `${matches} de ${reference.length} traços ficaram próximos da referência; ajuste a sequência, a direção ou o formato.`,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseKanjiStudySummary(value: unknown): KanjiStudySummary {
  if (!isRecord(value) || !isRecord(value['readingMeaning']))
    return { readings: [], meaningsPt: [] };
  const groups = value['readingMeaning']['groups'];
  if (!Array.isArray(groups)) return { readings: [], meaningsPt: [] };
  const readings = new Set<string>();
  const meanings = new Set<string>();
  for (const group of groups) {
    if (!isRecord(group)) continue;
    if (Array.isArray(group['readings'])) {
      for (const entry of group['readings']) {
        if (
          isRecord(entry) &&
          typeof entry['value'] === 'string' &&
          ['ja_on', 'ja_kun'].includes(String(entry['type']))
        ) {
          readings.add(entry['value'].replace(/^-/, ''));
        }
      }
    }
    if (Array.isArray(group['meanings'])) {
      for (const entry of group['meanings']) {
        if (isRecord(entry) && entry['lang'] === 'pt' && typeof entry['value'] === 'string')
          meanings.add(entry['value']);
      }
    }
  }
  return { readings: [...readings], meaningsPt: [...meanings] };
}
