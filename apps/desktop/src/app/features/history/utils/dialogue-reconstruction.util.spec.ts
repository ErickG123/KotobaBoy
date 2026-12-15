import { describe, expect, it } from 'vitest';
import type { DialogueFragment } from '../models/dialogue-reconstruction.model';
import {
  evaluateReconstructionCorpus,
  mergeDialogueUnits,
  reconstructDialogueUnits,
  splitDialogueUnit,
  undoReconstruction,
} from './dialogue-reconstruction.util';

function makeFragment(overrides: Partial<DialogueFragment>): DialogueFragment {
  return {
    id: 'f1',
    romSha256: 'rom-a',
    sessionId: 1,
    branchId: 'main',
    frameNumber: 10,
    monotonicTimestampMs: 100,
    regionId: 'dialogue-box',
    speaker: 'Oak',
    sourceKind: 'ocr',
    rawText: 'こんにちは',
    pageBreakAfter: false,
    revision: 1,
    ...overrides,
  };
}

describe('dialogue-reconstruction.util', () => {
  it('joins progressive and split dialogue while isolating branches, speakers, and legitimate repetition', () => {
    const fragments: DialogueFragment[] = [
      makeFragment({ id: 'f1', frameNumber: 10, monotonicTimestampMs: 100, rawText: 'ようこそ' }),
      makeFragment({
        id: 'f2',
        frameNumber: 20,
        monotonicTimestampMs: 200,
        rawText: 'ようこそ ポケモンのせかいへ！',
      }),
      makeFragment({
        id: 'f3',
        frameNumber: 30,
        monotonicTimestampMs: 300,
        speaker: 'Rival',
        rawText: 'ようこそ ポケモンのせかいへ！',
      }),
      makeFragment({
        id: 'f4',
        frameNumber: 40,
        monotonicTimestampMs: 400,
        branchId: 'branch-2',
        speaker: 'Rival',
        rawText: 'またね。',
      }),
    ];

    const state = reconstructDialogueUnits(fragments);
    expect(state.units).toHaveLength(3);
    expect(state.units[0].rawJoined).toBe('ようこそ ポケモンのせかいへ！');
    expect(state.units[0].orderedFragments.map((f) => f.id)).toEqual(['f1', 'f2']);
    expect(state.units[1].rawJoined).toBe('ようこそ ポケモンのせかいへ！');
    expect(state.units[2].branchId).toBe('branch-2');
  });

  it('supports transactional merge, split, undo, and invalidates derived caches without cross-branch merge', () => {
    const f1 = makeFragment({ id: 'f1', frameNumber: 10, rawText: 'おはよう。' });
    const f2 = makeFragment({ id: 'f2', frameNumber: 20, rawText: 'きょうも いいてんきだね。' });
    const f3 = makeFragment({ id: 'f3', frameNumber: 30, branchId: 'alt', rawText: 'べつのルート。' });

    const initial = reconstructDialogueUnits([f1, f2, f3]);
    expect(initial.units).toHaveLength(3);

    // Cross-branch merge must be ignored
    const blockedMerge = mergeDialogueUnits(initial, initial.units[0].id, initial.units[2].id);
    expect(blockedMerge.units).toHaveLength(3);

    const merged = mergeDialogueUnits(initial, initial.units[0].id, initial.units[1].id, '2026-12-15T12:00:00Z');
    expect(merged.units).toHaveLength(2);
    expect(merged.units[0].revision).toBe(2);
    expect(merged.units[0].derivedInvalidatedAt).toBe('2026-12-15T12:00:00Z');

    const split = splitDialogueUnit(merged, merged.units[0].id, 'f1');
    expect(split.units).toHaveLength(3);

    const undone = undoReconstruction(split);
    expect(undone.units).toHaveLength(2);
  });

  it('reports NOT_MEASURED on empty corpus and computes metrics on labeled pairs', () => {
    expect(evaluateReconstructionCorpus([]).status).toBe('NOT_MEASURED');

    const f1 = makeFragment({ id: 'f1', rawText: 'これは' });
    const f2 = makeFragment({ id: 'f2', rawText: 'テストです。' });
    const metrics = evaluateReconstructionCorpus([{ prev: f1, next: f2, expected: 'JOIN' }]);
    expect(metrics.status).toBe('MEASURED');
    expect(metrics.f1).toBe(1);
  });
});
