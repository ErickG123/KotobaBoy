import { describe, expect, it } from 'vitest';
import type { GrammarMatch } from '../models/grammar.model';
import { buildGrammarDisplaySegments } from './grammar-highlight.util';

function match(startUtf16: number, endUtf16: number): GrammarMatch {
  return {
    patternId: 'te-oku',
    span: {
      startByte: 0,
      endByte: 0,
      startUtf16,
      endUtf16,
      tokenStart: 0,
      tokenEnd: 1,
    },
    original: '',
    expansionProposal: null,
    alternativesPtBr: [],
    certainty: 'candidate-context-required',
    rulesetVersion: 'kotobaboy-grammar-0.2.0',
  };
}

describe('buildGrammarDisplaySegments', () => {
  it('uses UTF-16 offsets without changing Japanese or supplementary characters', () => {
    const source = '😀準備しとく。';
    const start = source.indexOf('し');
    expect(buildGrammarDisplaySegments(source, [match(start, start + 3)])).toEqual([
      { text: '😀準備', highlighted: false },
      { text: 'しとく', highlighted: true },
      { text: '。', highlighted: false },
    ]);
  });

  it('ignores invalid ranges and resolves overlapping candidates in order', () => {
    expect(buildGrammarDisplaySegments('abcde', [match(1, 4), match(2, 5), match(8, 9)])).toEqual([
      { text: 'a', highlighted: false },
      { text: 'bcd', highlighted: true },
      { text: 'e', highlighted: false },
    ]);
  });
});
