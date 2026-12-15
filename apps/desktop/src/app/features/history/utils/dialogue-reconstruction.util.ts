import type {
  ContinuityEvaluation,
  DialogueFragment,
  DialogueReconstructionState,
  DialogueUnit,
  LabeledDialoguePair,
  ReconstructionCorpusMetrics,
  ReconstructionProposal,
} from '../models/dialogue-reconstruction.model';

const TERMINAL_PUNCTUATION = /[。！？!?」』]$/;

/** Deterministic continuity evaluation between two ordered fragments. */
export function evaluateFragmentContinuity(
  prev: DialogueFragment,
  next: DialogueFragment,
): ContinuityEvaluation {
  if (prev.romSha256 !== next.romSha256) {
    return { decision: 'SPLIT', reasons: ['rom_boundary'], uncertainty: 'low' };
  }
  if (prev.sessionId !== next.sessionId) {
    return { decision: 'SPLIT', reasons: ['session_boundary'], uncertainty: 'low' };
  }
  if (prev.branchId !== next.branchId) {
    return { decision: 'SPLIT', reasons: ['branch_boundary'], uncertainty: 'low' };
  }
  if (prev.regionId !== next.regionId) {
    return { decision: 'SPLIT', reasons: ['roi_change'], uncertainty: 'low' };
  }
  if (prev.speaker && next.speaker && prev.speaker !== next.speaker) {
    return { decision: 'SPLIT', reasons: ['speaker_change'], uncertainty: 'low' };
  }

  const prevText = prev.rawText.trim();
  const nextText = next.rawText.trim();
  if (!prevText || !nextText) {
    return { decision: 'SPLIT', reasons: ['terminal_punctuation'], uncertainty: 'low' };
  }

  if (nextText.startsWith(prevText) && nextText.length > prevText.length) {
    return { decision: 'JOIN', reasons: ['progressive_prefix'], uncertainty: 'low' };
  }

  if (prevText === nextText) {
    return { decision: 'SPLIT', reasons: ['legitimate_repetition'], uncertainty: 'low' };
  }

  if (!TERMINAL_PUNCTUATION.test(prevText)) {
    return {
      decision: 'JOIN',
      reasons: ['incomplete_punctuation', 'same_speaker_same_roi'],
      uncertainty: 'medium',
    };
  }

  return { decision: 'SPLIT', reasons: ['terminal_punctuation'], uncertainty: 'low' };
}

/** Joins fragments into raw text without erasing progressive lineage or altering original text. */
export function joinFragmentsRaw(fragments: ReadonlyArray<DialogueFragment>): string {
  const effective: DialogueFragment[] = [];
  for (const frag of fragments) {
    const prev = effective[effective.length - 1];
    if (
      prev &&
      frag.rawText.trim().startsWith(prev.rawText.trim()) &&
      frag.rawText.trim().length > prev.rawText.trim().length
    ) {
      effective[effective.length - 1] = frag;
    } else {
      effective.push(frag);
    }
  }
  return effective.map((f) => f.rawText).join(effective.some((f) => f.pageBreakAfter) ? '\n' : '');
}

/** Reconstructs bounded dialogue units deterministically by frame and monotonic timestamp. */
export function reconstructDialogueUnits(
  fragments: ReadonlyArray<DialogueFragment>,
  maxWindow = 200,
): DialogueReconstructionState {
  const bounded = fragments.slice(-Math.max(1, maxWindow));
  const sorted = [...bounded].sort((a, b) => {
    if (a.frameNumber !== b.frameNumber) return a.frameNumber - b.frameNumber;
    if (a.monotonicTimestampMs !== b.monotonicTimestampMs) {
      return a.monotonicTimestampMs - b.monotonicTimestampMs;
    }
    return a.id.localeCompare(b.id);
  });

  const units: DialogueUnit[] = [];
  const proposals: ReconstructionProposal[] = [];

  for (const fragment of sorted) {
    const currentUnit = units[units.length - 1];
    if (!currentUnit) {
      units.push(createUnit([fragment]));
      continue;
    }

    const lastFragment = currentUnit.orderedFragments[currentUnit.orderedFragments.length - 1];
    const evaluation = evaluateFragmentContinuity(lastFragment, fragment);

    proposals.push({
      id: `prop-${lastFragment.id}-${fragment.id}`,
      fragmentIds: [lastFragment.id, fragment.id],
      decision: evaluation.decision,
      reasons: evaluation.reasons,
      uncertainty: evaluation.uncertainty,
      status: evaluation.decision === 'JOIN' ? 'accepted' : 'proposed',
      revision: 1,
    });

    if (evaluation.decision === 'JOIN') {
      const updatedFragments = [...currentUnit.orderedFragments, fragment];
      units[units.length - 1] = {
        ...currentUnit,
        orderedFragments: updatedFragments,
        rawJoined: joinFragmentsRaw(updatedFragments),
        provenance: updatedFragments.map((f) => `${f.sourceKind}:${f.id}@f${f.frameNumber}`),
      };
    } else {
      units.push(createUnit([fragment]));
    }
  }

  return { units, proposals, undoStack: [] };
}

/** Transactionally merges two adjacent/compatible units and invalidates derived caches. */
export function mergeDialogueUnits(
  state: DialogueReconstructionState,
  unitIdA: string,
  unitIdB: string,
  nowIso = new Date().toISOString(),
): DialogueReconstructionState {
  const idxA = state.units.findIndex((u) => u.id === unitIdA);
  const idxB = state.units.findIndex((u) => u.id === unitIdB);
  if (idxA === -1 || idxB === -1 || idxA === idxB) return state;

  const firstIdx = Math.min(idxA, idxB);
  const secondIdx = Math.max(idxA, idxB);
  const first = state.units[firstIdx];
  const second = state.units[secondIdx];
  if (first.sessionId !== second.sessionId || first.branchId !== second.branchId) {
    return state;
  }

  const combinedFragments = [...first.orderedFragments, ...second.orderedFragments];
  const merged: DialogueUnit = {
    ...first,
    orderedFragments: combinedFragments,
    rawJoined: joinFragmentsRaw(combinedFragments),
    provenance: combinedFragments.map((f) => `${f.sourceKind}:${f.id}@f${f.frameNumber}`),
    revision: Math.max(first.revision, second.revision) + 1,
    derivedInvalidatedAt: nowIso,
  };

  const nextUnits = state.units
    .map((u, idx) => (idx === firstIdx ? merged : u))
    .filter((_, idx) => idx !== secondIdx);

  return {
    ...state,
    units: nextUnits,
    undoStack: [...state.undoStack.slice(-19), state.units],
  };
}

/** Splits a unit after the given fragment ID and invalidates derived caches. */
export function splitDialogueUnit(
  state: DialogueReconstructionState,
  unitId: string,
  splitAfterFragmentId: string,
  nowIso = new Date().toISOString(),
): DialogueReconstructionState {
  const idx = state.units.findIndex((u) => u.id === unitId);
  if (idx === -1) return state;
  const target = state.units[idx];
  const splitIdx = target.orderedFragments.findIndex((f) => f.id === splitAfterFragmentId);
  if (splitIdx === -1 || splitIdx === target.orderedFragments.length - 1) return state;

  const leftFragments = target.orderedFragments.slice(0, splitIdx + 1);
  const rightFragments = target.orderedFragments.slice(splitIdx + 1);

  const leftUnit: DialogueUnit = {
    ...target,
    orderedFragments: leftFragments,
    rawJoined: joinFragmentsRaw(leftFragments),
    provenance: leftFragments.map((f) => `${f.sourceKind}:${f.id}@f${f.frameNumber}`),
    revision: target.revision + 1,
    derivedInvalidatedAt: nowIso,
  };
  const rightUnit: DialogueUnit = {
    ...createUnit(rightFragments),
    revision: target.revision + 1,
    derivedInvalidatedAt: nowIso,
  };

  const nextUnits = [...state.units.slice(0, idx), leftUnit, rightUnit, ...state.units.slice(idx + 1)];
  return {
    ...state,
    units: nextUnits,
    undoStack: [...state.undoStack.slice(-19), state.units],
  };
}

/** Reverts the last merge or split operation without losing fragment lineage. */
export function undoReconstruction(state: DialogueReconstructionState): DialogueReconstructionState {
  if (state.undoStack.length === 0) return state;
  const previous = state.undoStack[state.undoStack.length - 1];
  return {
    ...state,
    units: previous,
    undoStack: state.undoStack.slice(0, -1),
  };
}

/** Measures JOIN precision/recall/F1 on a labeled corpus, or returns NOT_MEASURED if empty. */
export function evaluateReconstructionCorpus(
  pairs: ReadonlyArray<LabeledDialoguePair>,
): ReconstructionCorpusMetrics {
  if (pairs.length === 0) {
    return {
      status: 'NOT_MEASURED',
      pairCount: 0,
      precision: null,
      recall: null,
      f1: null,
      falseMergeRate: null,
    };
  }

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const pair of pairs) {
    const predicted = evaluateFragmentContinuity(pair.prev, pair.next).decision;
    if (predicted === 'JOIN' && pair.expected === 'JOIN') tp += 1;
    else if (predicted === 'JOIN' && pair.expected !== 'JOIN') fp += 1;
    else if (predicted !== 'JOIN' && pair.expected === 'JOIN') fn += 1;
    else tn += 1;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const falseMergeRate = fp + tn > 0 ? fp / (fp + tn) : 0;

  return {
    status: 'MEASURED',
    pairCount: pairs.length,
    precision,
    recall,
    f1,
    falseMergeRate,
  };
}

function createUnit(fragments: DialogueFragment[]): DialogueUnit {
  const first = fragments[0];
  return {
    id: `unit-${first.id}`,
    romSha256: first.romSha256,
    sessionId: first.sessionId,
    branchId: first.branchId,
    orderedFragments: fragments,
    rawJoined: joinFragmentsRaw(fragments),
    correctedText: null,
    provenance: fragments.map((f) => `${f.sourceKind}:${f.id}@f${f.frameNumber}`),
    revision: 1,
    derivedInvalidatedAt: null,
  };
}
