export interface IpcCallRecord {
  cmd: string;
  args: Record<string, unknown> | null;
  timestampMs: number;
}

export interface HealthServicesMock {
  emulator: 'ready' | 'unavailable';
  ocr: 'ready' | 'unavailable';
  languageData: 'ready' | 'unavailable';
  sessionState: string;
}

export interface HealthResponseMock {
  appVersion: string;
  platform: string;
  services: HealthServicesMock;
}

export interface GameSummaryMock {
  sha256: string;
  platform: 'gb' | 'gbc' | 'gba';
  fileName: string;
  sizeBytes: number;
  available: boolean;
}

export interface RomIdentityMock {
  platform: 'gb' | 'gbc' | 'gba';
  sha256: string;
  sizeBytes: number;
}

export interface AudioDiagnosticsMock {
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

export interface EmulatorStatusMock {
  status: {
    state: 'idle' | 'running' | 'paused';
    platform: 'gb' | 'gbc' | 'gba' | null;
    romSha256: string | null;
    frameCount: number;
    fps: number;
    speedMultiplier: number;
    rewindBufferedFrames: number;
  };
  capabilities: {
    gb: boolean;
    gbc: boolean;
    gba: boolean;
    audioOutput: 'ready' | 'unavailable';
    saveStates: 'ready' | 'unavailable';
    memoryDomains: 'ready' | 'unavailable';
  };
  modifiedSession: boolean;
}

export interface VocabularyItemMock {
  id: number;
  surface: string;
  reading: string;
  baseForm: string;
  meaningPt: string;
  jlptLevel: string | null;
  gameSha256: string | null;
  createdAt: string;
}

export interface OcrResultMock {
  text: string;
  modelRevision: string;
  elapsedMs: number;
}

export interface TauriMockScenario {
  health?: Partial<HealthResponseMock>;
  games?: GameSummaryMock[];
  activeRom?: RomIdentityMock | null;
  selectRomResult?: RomIdentityMock | null;
  ocrReady?: boolean;
  ocrResult?: OcrResultMock;
  deferOcr?: boolean;
  ocrError?: string | null;
  vocabulary?: VocabularyItemMock[];
  languageDataRelease?: string | null;
  audioDiagnostics?: Partial<AudioDiagnosticsMock>;
  commandErrors?: Record<string, string>;
}

export interface KotobaBoyE2eBridge {
  calls: IpcCallRecord[];
  resolvePendingOcr: (result?: OcrResultMock) => boolean;
  rejectPendingOcr: (message: string) => boolean;
  pendingOcrCount: () => number;
  emitEvent: (event: string, payload: unknown) => void;
  setNextSelectRom: (rom: RomIdentityMock | null) => void;
  setCommandError: (cmd: string, message: string | null) => void;
}
