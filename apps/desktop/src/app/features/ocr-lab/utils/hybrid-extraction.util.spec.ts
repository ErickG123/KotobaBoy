import { describe, expect, it } from 'vitest';
import { resolveExtractionCandidates } from './hybrid-extraction.util';

describe('Hybrid Extraction Resolver (ADV-02)', () => {
  it('selects single or unanimous candidates and withholds auto-selection on divergence', () => {
    const divergent = resolveExtractionCandidates([
      {
        id: 'mem-1',
        method: 'memory_char_table',
        raw: '冒険',
        normalized: '冒険',
        sourceRef: 'wram:0x100',
        qualityKind: 'exact-table',
        qualityValue: null,
        warnings: [],
      },
      {
        id: 'ocr-1',
        method: 'ocr',
        raw: '冒検',
        normalized: '冒検',
        sourceRef: 'frame:10',
        qualityKind: 'elapsed-ms',
        qualityValue: 40,
        warnings: [],
      },
    ]);
    expect(divergent.chosenId).toBeNull();
    expect(divergent.fallbackReason).toContain('ocr-1');
  });
});
