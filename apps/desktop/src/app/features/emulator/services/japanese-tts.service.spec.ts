import { afterEach, describe, expect, it, vi } from 'vitest';
import { JapaneseTtsService } from './japanese-tts.service';

class FakeSpeechSynthesisUtterance {
  voice: SpeechSynthesisVoice | null = null;
  lang = '';
  rate = 1;
  volume = 1;
  onend: ((event: SpeechSynthesisEvent) => void) | null = null;
  onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;

  constructor(readonly text: string) {}
}

const localVoice = {
  voiceURI: 'local-ja-jp',
  name: 'Japanese local voice',
  lang: 'ja-JP',
  localService: true,
  default: false,
};

function installSpeechSynthesis(): FakeSpeechSynthesisUtterance[] {
  const utterances: FakeSpeechSynthesisUtterance[] = [];
  vi.stubGlobal('SpeechSynthesisUtterance', FakeSpeechSynthesisUtterance);
  vi.stubGlobal('speechSynthesis', {
    addEventListener: vi.fn(),
    getVoices: vi.fn(() => [localVoice]),
    cancel: vi.fn(),
    speak: vi.fn((utterance: FakeSpeechSynthesisUtterance) => utterances.push(utterance)),
  });
  return utterances;
}

function request(text: string) {
  return {
    text,
    voiceId: localVoice.voiceURI,
    rate: 0.7,
    volume: 0.5,
    repeatCount: 1,
    repeatDelayMs: 0,
  };
}

describe('JapaneseTtsService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('completes speech using only a local Japanese voice', async () => {
    const utterances = installSpeechSynthesis();
    const service = new JapaneseTtsService();
    const playback = service.speak(request('準備しておく。'));

    expect(utterances).toHaveLength(1);
    expect(utterances[0]?.voice?.voiceURI).toBe(localVoice.voiceURI);
    expect(utterances[0]?.rate).toBe(0.7);
    expect(utterances[0]?.volume).toBe(0.5);
    utterances[0]?.onend?.(new Event('end') as SpeechSynthesisEvent);
    await playback;

    expect(service.playback().status).toBe('idle');
    expect(service.playback().message).toBe('Reprodução concluída.');
  });

  it('ignores a late completion from a cancelled utterance', async () => {
    const utterances = installSpeechSynthesis();
    const service = new JapaneseTtsService();
    const previousPlayback = service.speak(request('前の文章'));
    const previous = utterances[0];
    service.cancel();
    const currentPlayback = service.speak(request('新しい文章'));
    const current = utterances[1];

    previous?.onend?.(new Event('end') as SpeechSynthesisEvent);
    expect(service.playback().status).toBe('speaking');
    current?.onend?.(new Event('end') as SpeechSynthesisEvent);
    await Promise.all([previousPlayback, currentPlayback]);

    expect(service.playback().status).toBe('idle');
  });

  it('bounds repeat count before scheduling repeated speech', async () => {
    const utterances = installSpeechSynthesis();
    const service = new JapaneseTtsService();
    const playback = service.speak({ ...request('もう一度'), repeatCount: 9, repeatDelayMs: 0 });
    expect(utterances).toHaveLength(1);
    utterances[0]?.onend?.(new Event('end') as SpeechSynthesisEvent);
    await vi.waitFor(() => expect(utterances).toHaveLength(2));
    utterances[1]?.onend?.(new Event('end') as SpeechSynthesisEvent);
    await vi.waitFor(() => expect(utterances).toHaveLength(3));
    utterances[2]?.onend?.(new Event('end') as SpeechSynthesisEvent);
    await playback;
  });
});
