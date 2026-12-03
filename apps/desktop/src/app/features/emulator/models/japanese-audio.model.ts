import type { Signal } from '@angular/core';

export interface TtsVoice {
  id: string;
  name: string;
  language: string;
  local: boolean;
}

export interface TtsRequest {
  text: string;
  voiceId: string;
  rate: number;
  volume: number;
  repeatCount: number;
  repeatDelayMs: number;
}

export type PlaybackStatus = 'idle' | 'speaking' | 'unavailable' | 'error';

export interface PlaybackState {
  status: PlaybackStatus;
  provider: 'system-speech';
  message: string;
  voiceId: string | null;
}

export interface MixerPreferences {
  ttsVolume: number;
  duckGame: boolean;
  duckRatio: number;
}

export interface ShadowingSession {
  mimeType: string;
  durationMs: number;
  recordedAt: string;
}

export interface TtsProvider {
  readonly voices: Signal<TtsVoice[]>;
  readonly playback: Signal<PlaybackState>;
  refreshVoices(): void;
  speak(request: TtsRequest): Promise<void>;
  cancel(): void;
}
