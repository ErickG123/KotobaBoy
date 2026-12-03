import { Injectable, signal } from '@angular/core';
import type {
  MixerPreferences,
  PlaybackState,
  TtsProvider,
  TtsRequest,
  TtsVoice,
} from '../models/japanese-audio.model';
import {
  boundedRepeatCount,
  boundedRepeatDelayMs,
  localJapaneseVoices,
} from '../utils/japanese-audio.util';

const MIXER_KEY = 'kotobaboy.japanese-audio.mixer.v1';
const DEFAULT_MIXER: MixerPreferences = { ttsVolume: 0.75, duckGame: false, duckRatio: 0.4 };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable({ providedIn: 'root' })
export class JapaneseTtsService implements TtsProvider {
  readonly voices = signal<TtsVoice[]>([]);
  readonly playback = signal<PlaybackState>({
    status: 'unavailable',
    provider: 'system-speech',
    message: 'Voz japonesa local indisponível neste sistema.',
    voiceId: null,
  });
  readonly mixerPreferences = signal<MixerPreferences>(this.readMixerPreferences());

  private activeResolve: (() => void) | null = null;
  private delayTimer: ReturnType<typeof setTimeout> | null = null;
  private delayResolve: (() => void) | null = null;
  private utterance: SpeechSynthesisUtterance | null = null;
  private requestGeneration = 0;
  private utteranceGeneration = 0;
  constructor() {
    if (typeof globalThis.speechSynthesis !== 'undefined') {
      globalThis.speechSynthesis.addEventListener('voiceschanged', () => this.refreshVoices());
      this.refreshVoices();
    }
  }

  refreshVoices(): void {
    if (typeof globalThis.speechSynthesis === 'undefined') {
      this.voices.set([]);
      this.playback.set({
        status: 'unavailable',
        provider: 'system-speech',
        message: 'Síntese de voz do sistema indisponível.',
        voiceId: null,
      });
      return;
    }
    const available = localJapaneseVoices(globalThis.speechSynthesis.getVoices());
    this.voices.set(available);
    this.playback.set({
      status: available.length ? 'idle' : 'unavailable',
      provider: 'system-speech',
      message: available.length
        ? 'Usando apenas vozes japonesas locais instaladas.'
        : 'Instale uma voz ja-JP local do sistema para ativar a síntese.',
      voiceId: null,
    });
  }

  setMixerPreferences(preferences: MixerPreferences): void {
    const bounded: MixerPreferences = {
      ttsVolume: this.clamp(preferences.ttsVolume, 0, 1, DEFAULT_MIXER.ttsVolume),
      duckGame: preferences.duckGame,
      duckRatio: this.clamp(preferences.duckRatio, 0.1, 0.8, DEFAULT_MIXER.duckRatio),
    };
    this.mixerPreferences.set(bounded);
    try {
      globalThis.localStorage.setItem(MIXER_KEY, JSON.stringify(bounded));
    } catch {
      // Preferences remain active for this session if local storage is unavailable.
    }
  }

  async speak(request: TtsRequest): Promise<void> {
    this.cancel();
    const token = ++this.requestGeneration;
    if (!request.text.trim() || request.text.length > 2_000) {
      throw new Error('O texto para síntese deve conter de 1 a 2.000 caracteres.');
    }
    const voices = this.voices();
    const voice = voices.find((candidate) => candidate.id === request.voiceId) ?? voices[0];
    if (!voice || typeof globalThis.speechSynthesis === 'undefined') {
      this.playback.set({
        status: 'unavailable',
        provider: 'system-speech',
        message: 'Nenhuma voz japonesa local está disponível.',
        voiceId: null,
      });
      throw new Error('Nenhuma voz japonesa local está disponível.');
    }
    this.playback.set({
      status: 'speaking',
      provider: 'system-speech',
      message: `Síntese local em andamento: ${voice.name}.`,
      voiceId: voice.id,
    });
    try {
      const repeatCount = boundedRepeatCount(request.repeatCount);
      for (let index = 0; index < repeatCount; index += 1) {
        if (token !== this.requestGeneration) return;
        await this.speakOnce(request, voice);
        if (index + 1 < repeatCount) {
          await this.wait(boundedRepeatDelayMs(request.repeatDelayMs));
        }
      }
      if (token === this.requestGeneration) {
        this.playback.set({
          status: 'idle',
          provider: 'system-speech',
          message: 'Reprodução concluída.',
          voiceId: voice.id,
        });
      }
    } catch (error) {
      if (token === this.requestGeneration) {
        this.playback.set({
          status: 'error',
          provider: 'system-speech',
          message: 'A voz do sistema não conseguiu reproduzir o texto.',
          voiceId: voice.id,
        });
      }
      throw error;
    }
  }

  cancel(): void {
    this.requestGeneration += 1;
    const wasSpeaking = this.playback().status === 'speaking';
    this.utteranceGeneration += 1;
    this.utterance = null;
    const resolveActive = this.activeResolve;
    this.activeResolve = null;
    if (this.delayTimer) clearTimeout(this.delayTimer);
    this.delayTimer = null;
    const resolveDelay = this.delayResolve;
    this.delayResolve = null;
    if (typeof globalThis.speechSynthesis !== 'undefined') globalThis.speechSynthesis.cancel();
    resolveActive?.();
    resolveDelay?.();
    this.playback.update((state) => ({
      ...state,
      status: this.voices().length ? 'idle' : 'unavailable',
      message: wasSpeaking ? 'Reprodução cancelada.' : state.message,
    }));
  }

  private speakOnce(request: TtsRequest, voice: TtsVoice): Promise<void> {
    const nativeVoice = globalThis.speechSynthesis
      .getVoices()
      .find((candidate) => candidate.voiceURI === voice.id && candidate.localService);
    if (!nativeVoice)
      return Promise.reject(new Error('A voz selecionada deixou de estar disponível.'));
    return new Promise<void>((resolve, reject) => {
      const utteranceGeneration = ++this.utteranceGeneration;
      const utterance = new SpeechSynthesisUtterance(request.text);
      utterance.voice = nativeVoice;
      utterance.lang = nativeVoice.lang;
      utterance.rate = request.rate === 0.7 ? 0.7 : 1;
      utterance.volume = this.clamp(request.volume, 0, 1, DEFAULT_MIXER.ttsVolume);
      this.utterance = utterance;
      this.activeResolve = resolve;
      utterance.onend = () => this.finishUtterance(utteranceGeneration, resolve);
      utterance.onerror = (event) => {
        this.finishUtterance(utteranceGeneration, () =>
          reject(new Error(`Falha de síntese: ${event.error}`)),
        );
      };
      try {
        globalThis.speechSynthesis.speak(utterance);
      } catch (error) {
        this.finishUtterance(utteranceGeneration, () => reject(error));
      }
    });
  }

  private wait(durationMs: number): Promise<void> {
    return new Promise((resolve) => {
      this.delayResolve = resolve;
      this.delayTimer = setTimeout(() => {
        this.delayTimer = null;
        this.delayResolve = null;
        resolve();
      }, durationMs);
    });
  }

  private finishUtterance(generation: number, complete: () => void): void {
    if (generation !== this.utteranceGeneration) return;
    this.utterance = null;
    this.activeResolve = null;
    complete();
  }

  private readMixerPreferences(): MixerPreferences {
    try {
      const parsed: unknown = JSON.parse(globalThis.localStorage.getItem(MIXER_KEY) ?? 'null');
      if (!isRecord(parsed)) return { ...DEFAULT_MIXER };
      const value = parsed;
      return {
        ttsVolume: this.clamp(value['ttsVolume'], 0, 1, DEFAULT_MIXER.ttsVolume),
        duckGame: value['duckGame'] === true,
        duckRatio: this.clamp(value['duckRatio'], 0.1, 0.8, DEFAULT_MIXER.duckRatio),
      };
    } catch {
      return { ...DEFAULT_MIXER };
    }
  }

  private clamp(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.max(min, Math.min(max, value));
  }
}
