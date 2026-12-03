import type { TtsVoice } from '../models/japanese-audio.model';
import type { MixerPreferences } from '../models/japanese-audio.model';

export function isKanaReading(value: string): boolean {
  const normalized = value.trim();
  return (
    normalized.length > 0 && /^[\p{Script=Hiragana}\p{Script=Katakana}ー・\s]+$/u.test(normalized)
  );
}

export function localJapaneseVoices(
  voices: Array<Pick<SpeechSynthesisVoice, 'localService' | 'lang' | 'voiceURI' | 'name'>>,
): TtsVoice[] {
  return voices
    .filter((voice) => voice.localService && voice.lang.toLowerCase().startsWith('ja'))
    .map((voice) => ({
      id: voice.voiceURI,
      name: voice.name,
      language: voice.lang,
      local: voice.localService,
    }));
}

export function boundedRepeatCount(count: number): number {
  return Number.isInteger(count) ? Math.max(1, Math.min(count, 3)) : 1;
}

export function boundedRepeatDelayMs(delayMs: number): number {
  if (!Number.isFinite(delayMs)) return 0;
  return Math.max(0, Math.min(Math.round(delayMs), 2_000));
}

export function gameVolumeForSpeech(
  savedVolume: number,
  preferences: MixerPreferences,
  speechActive: boolean,
): number {
  const base = Math.max(0, Math.min(1, savedVolume));
  if (!speechActive || !preferences.duckGame) return base;
  return base * Math.max(0.1, Math.min(0.8, preferences.duckRatio));
}
