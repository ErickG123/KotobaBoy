import { describe, expect, it } from 'vitest';
import { buildProviderRegistry } from './provider-registry.util';

describe('buildProviderRegistry', () => {
  it('does not probe or enable loopback models implicitly and keeps third-party code blocked', () => {
    const entries = buildProviderRegistry({
      ocrConfigured: false,
      dictionaryRelease: null,
      grammarRulesetVersion: 'grammar-v1',
      ollamaModels: null,
      localJapaneseVoices: null,
    });
    expect(entries.find((entry) => entry.id === 'ollama-local')?.health).toBe('not-checked');
    expect(entries.find((entry) => entry.id === 'third-party-extensions')?.health).toBe('blocked');
    expect(entries.find((entry) => entry.id === 'translation-disabled')?.health).toBe('ready');
  });

  it('reports local provider availability from real status inputs', () => {
    const entries = buildProviderRegistry({
      ocrConfigured: true,
      dictionaryRelease: 'local-data-r1',
      grammarRulesetVersion: 'grammar-v1',
      ollamaModels: ['qwen-local'],
      localJapaneseVoices: 2,
    });
    expect(entries.find((entry) => entry.id === 'manga-ocr-local')?.health).toBe('ready');
    expect(entries.find((entry) => entry.id === 'ollama-local')?.health).toBe('ready');
    expect(entries.find((entry) => entry.id === 'web-speech-local')?.health).toBe('ready');
  });
});
