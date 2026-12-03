import type { NormalizedStrokePoint } from '../models/kanji-stroke.model';

const MAX_STROKES = 500;
const MAX_POINTS = 50_000;

export function serializeStrokeSvg(strokes: NormalizedStrokePoint[][]): string {
  validateStrokes(strokes);
  const paths = strokes
    .map((stroke) => {
      const [first, ...rest] = stroke;
      if (!first) return '';
      const commands = [`M ${coordinate(first.x)} ${coordinate(first.y)}`];
      for (const point of rest) commands.push(`L ${coordinate(point.x)} ${coordinate(point.y)}`);
      return `<path d="${commands.join(' ')}"/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><g fill="none" stroke="#20252b" stroke-linecap="round" stroke-linejoin="round" stroke-width="0.012">${paths}</g></svg>`;
}

export function validateStrokes(strokes: NormalizedStrokePoint[][]): void {
  if (!strokes.length || strokes.length > MAX_STROKES) {
    throw new Error('O desenho precisa conter de 1 a 500 tra?os para exporta??o.');
  }
  let pointCount = 0;
  for (const stroke of strokes) {
    if (stroke.length < 2) throw new Error('Cada tra?o precisa conter ao menos dois pontos.');
    pointCount += stroke.length;
    if (pointCount > MAX_POINTS)
      throw new Error('O desenho excede o limite de pontos para exporta??o.');
    for (const point of stroke) {
      if (
        !Number.isFinite(point.x) ||
        !Number.isFinite(point.y) ||
        point.x < 0 ||
        point.x > 1 ||
        point.y < 0 ||
        point.y > 1
      ) {
        throw new Error('O desenho cont?m coordenadas inv?lidas.');
      }
    }
  }
}

function coordinate(value: number): string {
  return value.toFixed(4);
}
