export interface DialogueDetectionRegion {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface DialogueDetectionProfile {
  enabled: boolean;
  region: DialogueDetectionRegion | null;
  stabilitySamples: 3 | 4 | 5 | 6;
}

export type DialogueDetectionState = 'manual' | 'watching' | 'changing' | 'candidate';

export interface DialogueCandidate {
  id: string;
  romSha256: string;
  sessionId: number;
  detectedAt: string;
  region: DialogueDetectionRegion;
  frameHash: string;
  latencyMs: number;
}

export interface DialogueDetectionMetrics {
  candidateCount: number;
  ignoredCandidateCount: number;
  deferredSampleCount: number;
  lastDetectionLatencyMs: number | null;
}

export interface DialogueFrameSample {
  fingerprint: string;
  luma: Uint8Array;
  variance: number;
}
