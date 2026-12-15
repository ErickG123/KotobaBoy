export type ReplayPlatform = 'gb' | 'gbc' | 'gba';

export type ReplayOutcome = 'MATCH' | 'DIVERGED' | 'INCOMPATIBLE' | 'CANCELLED' | 'TRUNCATED';

export interface ReplayInputEvent {
  frame: number;
  mask: number;
  action: 'press' | 'release';
}

export interface ReplayCheckpointRef {
  id: string;
  frame: number;
  stateHash: string;
  romSha256: string;
  coreAbiVersion: string;
}

export interface ReplayManifest {
  schemaVersion: 1;
  id: string;
  romSha256: string;
  platform: ReplayPlatform;
  coreAbiVersion: string;
  nonDeterminismSources: string[];
  maxFrames: number;
  events: ReplayInputEvent[];
  checkpoints: ReplayCheckpointRef[];
}

export interface ReplayVerificationResult {
  outcome: ReplayOutcome;
  firstDivergenceFrame: number | null;
  reason: string | null;
  neutralizedKeys: boolean;
  verifiedCheckpoints: number;
}
