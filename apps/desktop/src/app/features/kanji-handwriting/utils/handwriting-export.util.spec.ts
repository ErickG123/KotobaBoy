import { describe, expect, it } from 'vitest';
import { serializeStrokeSvg, validateStrokes } from './handwriting-export.util';

const drawing = [
  [
    { x: 0.1, y: 0.2 },
    { x: 0.9, y: 0.8 },
  ],
];

describe('handwriting export', () => {
  it('exports only normalized user paths in a self-contained SVG', () => {
    const svg = serializeStrokeSvg(drawing);
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">');
    expect(svg).toContain('M 0.1000 0.2000 L 0.9000 0.8000');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('href=');
  });

  it('rejects empty, incomplete, excessive, and out-of-range drawings', () => {
    expect(() => validateStrokes([])).toThrow('1 a 500');
    expect(() => validateStrokes([[{ x: 0.5, y: 0.5 }]])).toThrow('dois pontos');
    expect(() =>
      validateStrokes([
        [
          { x: -0.1, y: 0.5 },
          { x: 0.8, y: 0.5 },
        ],
      ]),
    ).toThrow('coordenadas');
    expect(() =>
      validateStrokes([Array.from({ length: 50_001 }, () => ({ x: 0.5, y: 0.5 }))]),
    ).toThrow('pontos');
  });
});
