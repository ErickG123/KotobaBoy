export type GbaRegion = 'USA' | 'JPN' | 'EUR' | 'UNKNOWN';

export type GbaButton =
  | 'A'
  | 'B'
  | 'Select'
  | 'Start'
  | 'Right'
  | 'Left'
  | 'Up'
  | 'Down'
  | 'R'
  | 'L';

export interface GbaRomHeader {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  title: string;
  gameCode: string;
  makerCode: string;
  region: GbaRegion;
  version: number;
  checksum: number;
  expectedChecksum: number;
  headerChecksumValid: boolean;
  platform: 'gba';
}

export interface FrameObservation {
  sequence: number;
  width: number;
  height: number;
  nonZeroPixels: number;
  frameHash: string;
}

export interface AudioMetricsSnapshot {
  sampleRateHz: number;
  channels: number;
  producedFrames: number;
  droppedFrames: number;
  nonSilentSamples: number;
  deviceName: string | null;
  outputSampleRateHz: number | null;
  outputChannels: number | null;
  streamActive: boolean;
  callbackFrames: number;
  underrunFrames: number;
  bufferCapacityFrames: number;
  bufferOccupancyFrames: number;
  outputError: string | null;
}

export type GameScenarioStep =
  | { type: 'waitFrames'; frames: number }
  | { type: 'press'; buttons: GbaButton[]; holdFrames: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'stepFrame' }
  | { type: 'saveQuickState' }
  | { type: 'loadQuickState' };

export interface GameScenario {
  id: string;
  romHash: string;
  requiredGameCode: string;
  steps: GameScenarioStep[];
}

export type CorpusReviewState = 'UNREVIEWED' | 'HUMAN_REVIEWED' | 'REJECTED';
export type CorpusSplit = 'dev' | 'calibration' | 'holdout';

export interface LocalCorpusSample {
  id: string;
  romSha256: string;
  gameCode: string;
  revision: number;
  region: GbaRegion;
  scenarioId: string;
  frameSequence: number;
  roi: { x: number; y: number; width: number; height: number };
  recognizedText: string | null;
  referenceText: string | null;
  reviewState: CorpusReviewState;
  split: CorpusSplit;
  provider: string;
  preprocessing: string;
}
