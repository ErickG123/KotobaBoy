export type DialogueSourceKind = 'ocr' | 'memory' | 'manual';

export type ContinuityDecision = 'JOIN' | 'SPLIT' | 'UNCERTAIN';

export type ContinuityReason =
  | 'progressive_prefix'
  | 'incomplete_punctuation'
  | 'same_speaker_same_roi'
  | 'explicit_merge'
  | 'session_boundary'
  | 'branch_boundary'
  | 'rom_boundary'
  | 'speaker_change'
  | 'roi_change'
  | 'terminal_punctuation'
  | 'legitimate_repetition';

export interface DialogueFragment {
  id: string;
  romSha256: string;
  sessionId: number;
  branchId: string;
  frameNumber: number;
  monotonicTimestampMs: number;
  regionId: string;
  speaker: string | null;
  sourceKind: DialogueSourceKind;
  rawText: string;
  pageBreakAfter: boolean;
  revision: number;
}

export interface ReconstructionProposal {
  id: string;
  fragmentIds: string[];
  decision: ContinuityDecision;
  reasons: ContinuityReason[];
  uncertainty: 'low' | 'medium' | 'high';
  status: 'proposed' | 'accepted' | 'rejected';
  revision: number;
}

export interface DialogueUnit {
  id: string;
  romSha256: string;
  sessionId: number;
  branchId: string;
  orderedFragments: DialogueFragment[];
  rawJoined: string;
  correctedText: string | null;
  provenance: string[];
  revision: number;
  derivedInvalidatedAt: string | null;
}

export interface DialogueReconstructionState {
  units: DialogueUnit[];
  proposals: ReconstructionProposal[];
  undoStack: DialogueUnit[][];
}

export interface ContinuityEvaluation {
  decision: ContinuityDecision;
  reasons: ContinuityReason[];
  uncertainty: 'low' | 'medium' | 'high';
}

export interface LabeledDialoguePair {
  prev: DialogueFragment;
  next: DialogueFragment;
  expected: ContinuityDecision;
}

export interface ReconstructionCorpusMetrics {
  status: 'MEASURED' | 'NOT_MEASURED';
  pairCount: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  falseMergeRate: number | null;
}
