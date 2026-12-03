import { describe, expect, it } from 'vitest';
import {
  boundedRepeatCount,
  boundedRepeatDelayMs,
  gameVolumeForSpeech,
  isKanaReading,
  localJapaneseVoices,
} from './japanese-audio.util';

describe('Japanese speech helpers', () => {
  it('accepts kana-only readings and rejects unresolved kanji or Latin input', () => {
    expect(isKanaReading('ねこ')).toBe(true);
    expect(isKanaReading('ネコー・')).toBe(true);
    expect(isKanaReading('猫')).toBe(false);
    expect(isKanaReading('neko')).toBe(false);
    expect(isKanaReading('')).toBe(false);
  });

  it('exposes only locally installed Japanese voices', () => {
    const voices = localJapaneseVoices([
      { name: 'Local Japanese', lang: 'ja-JP', voiceURI: 'local-ja', localService: true },
      { name: 'Remote Japanese', lang: 'ja-JP', voiceURI: 'remote-ja', localService: false },
      { name: 'Local English', lang: 'en-US', voiceURI: 'local-en', localService: true },
    ]);
    expect(voices.map((voice) => voice.id)).toEqual(['local-ja']);
  });

  it('bounds replay to three passes', () => {
    expect(boundedRepeatCount(3)).toBe(3);
    expect(boundedRepeatCount(9)).toBe(3);
    expect(boundedRepeatCount(0)).toBe(1);
    expect(boundedRepeatCount(1.5)).toBe(1);
  });

  it('bounds replay delay to finite values no longer than two seconds', () => {
    expect(boundedRepeatDelayMs(250.4)).toBe(250);
    expect(boundedRepeatDelayMs(5_000)).toBe(2_000);
    expect(boundedRepeatDelayMs(-10)).toBe(0);
    expect(boundedRepeatDelayMs(Number.NaN)).toBe(0);
  });

  it('ducks only the runtime output and preserves the saved game volume', () => {
    const preferences = { ttsVolume: 0.6, duckGame: true, duckRatio: 0.4 };
    expect(gameVolumeForSpeech(0.8, preferences, true)).toBeCloseTo(0.32);
    expect(gameVolumeForSpeech(0.8, preferences, false)).toBe(0.8);
    expect(gameVolumeForSpeech(0.8, { ...preferences, duckGame: false }, true)).toBe(0.8);
    expect(preferences).toEqual({ ttsVolume: 0.6, duckGame: true, duckRatio: 0.4 });
  });
});
