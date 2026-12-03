export interface EmulatorRecordingStatus {
  supported: boolean;
  active: boolean;
  durationMs: number;
  bytesWritten: number;
  error: string | null;
  savedPath: string | null;
}

export interface RecordingMimeType {
  mimeType: string;
  extension: 'webm';
}

export interface RecordingOptions {
  frameRate: number;
  videoBitsPerSecond: number;
  maxDurationMs: number;
  maxBytes: number;
}

export interface RecordingSession {
  id: string;
  startedAt: number;
}

export interface EncoderCapabilities {
  available: boolean;
  mimeType: RecordingMimeType | null;
  audioCapture: false;
}
