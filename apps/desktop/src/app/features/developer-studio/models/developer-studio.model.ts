import type { AudioDiagnostics } from '../../../core/models/audio-diagnostics.model';

export type InspectionSupport = 'ready' | 'unavailable' | 'unsupported';

export interface EmulatorInspectionStatus {
  status: { state: 'idle' | 'loading' | 'running' | 'paused' | 'stopping' | 'error' };
  capabilities: {
    gb: boolean;
    gbc: boolean;
    gba: boolean;
    audioOutput: InspectionSupport;
    saveStates: InspectionSupport;
    memoryDomains: InspectionSupport;
  };
  modifiedSession: boolean;
}

export interface DeveloperInspectionSnapshot {
  capturedAt: number;
  emulator: EmulatorInspectionStatus;
  audio: AudioDiagnostics;
  ocrConfigured: boolean;
  dictionaryRelease: string | null;
}

export interface RedactedDiagnosticSnapshot {
  capturedAt: number;
  sessionState: string;
  capabilities: EmulatorInspectionStatus['capabilities'];
  audio: {
    sampleRateHz: number;
    channels: number;
    outputSampleRateHz: number | null;
    outputChannels: number | null;
    streamActive: boolean;
    callbackFrames: number;
    producedFrames: number;
    droppedFrames: number;
    underrunFrames: number;
    bufferCapacityFrames: number;
    bufferOccupancyFrames: number;
    nonSilentSamples: number;
  };
  ocrConfigured: boolean;
}

export interface DiagnosticExport {
  schemaVersion: 1;
  exportedAt: number;
  samples: RedactedDiagnosticSnapshot[];
}

export type MemoryDomainName = 'wram' | 'iwram' | 'vram' | 'oam';
