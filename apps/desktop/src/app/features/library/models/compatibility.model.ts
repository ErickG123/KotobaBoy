export type CapabilityKey =
  | 'boot'
  | 'video'
  | 'input'
  | 'audio_pcm'
  | 'audio_audible'
  | 'saves'
  | 'rewind'
  | 'ocr'
  | 'dialogue_detection'
  | 'memory_read'
  | 'tiles'
  | 'glyphs'
  | 'nlp'
  | 'translation'
  | 'performance';

export type CapabilityResult = 'VERIFIED' | 'PARTIAL' | 'FAILED' | 'UNKNOWN' | 'UNSUPPORTED';

export type ObservationMethod = 'automated' | 'manual' | 'native';

export type CompatibilityFilter = 'all' | 'verified' | 'partial' | 'unknown';

export interface CapabilityObservation {
  romSha256: string;
  coreVersion: string;
  abiVersion: string;
  profileRevision: string;
  capability: CapabilityKey;
  method: ObservationMethod;
  result: CapabilityResult;
  evidenceRef: string;
  observedAt: string;
  scope: string;
}

export interface CompatibilityManifestV1 {
  schemaVersion: 1;
  exportedAt: string;
  coreVersion: string;
  abiVersion: string;
  observations: CapabilityObservation[];
}

export interface CompatibilitySummary {
  romSha256: string;
  verifiedCount: number;
  partialCount: number;
  failedCount: number;
  unknownCount: number;
  outdatedCount: number;
  status: 'verified' | 'partial' | 'failed' | 'unknown';
}
