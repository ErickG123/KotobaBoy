import { describe, expect, it } from 'vitest';
import { DEFAULT_PROVIDER_SELECTION, normalizeProviderSelection } from './provider-selection.util';

describe('normalizeProviderSelection', () => {
  it('returns defaults on invalid or missing values', () => {
    expect(normalizeProviderSelection(null)).toEqual(DEFAULT_PROVIDER_SELECTION);
    expect(
      normalizeProviderSelection({
        ocrProviderId: 'unknown-third-party',
        translationProviderId: 'ollama-loopback',
      }),
    ).toEqual({
      ...DEFAULT_PROVIDER_SELECTION,
      translationProviderId: 'ollama-loopback',
    });
  });

  it('rejects blocked or unverified provider IDs', () => {
    expect(
      normalizeProviderSelection({
        translationProviderId: 'external-plugin-dll',
        ttsProviderId: 'remote-cloud-tts',
      }),
    ).toEqual(DEFAULT_PROVIDER_SELECTION);
  });
});
