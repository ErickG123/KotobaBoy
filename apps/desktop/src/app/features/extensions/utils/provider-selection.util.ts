import type { ProviderSelectionConfig } from '../models/provider-registry.model';

export const DEFAULT_PROVIDER_SELECTION: ProviderSelectionConfig = {
  ocrProviderId: 'manga-ocr-local',
  translationProviderId: 'translation-disabled',
  dictionaryProviderId: 'jmdict-kanjidic-sqlite',
  grammarProviderId: 'lindera-ipadic',
  ttsProviderId: 'web-speech-local',
};

const ALLOWED_OCR = new Set(['manga-ocr-local']);
const ALLOWED_TRANSLATION = new Set(['translation-disabled', 'ollama-loopback']);
const ALLOWED_DICTIONARY = new Set(['jmdict-kanjidic-sqlite']);
const ALLOWED_GRAMMAR = new Set(['lindera-ipadic']);
const ALLOWED_TTS = new Set(['web-speech-local']);

function pickAllowed(value: unknown, allowed: Set<string>, fallback: string): string {
  return typeof value === 'string' && allowed.has(value) ? value : fallback;
}

export function normalizeProviderSelection(raw: unknown): ProviderSelectionConfig {
  if (typeof raw !== 'object' || raw === null) {
    return { ...DEFAULT_PROVIDER_SELECTION };
  }
  const record = raw as Record<string, unknown>;
  return {
    ocrProviderId: pickAllowed(
      record['ocrProviderId'],
      ALLOWED_OCR,
      DEFAULT_PROVIDER_SELECTION.ocrProviderId,
    ),
    translationProviderId: pickAllowed(
      record['translationProviderId'],
      ALLOWED_TRANSLATION,
      DEFAULT_PROVIDER_SELECTION.translationProviderId,
    ),
    dictionaryProviderId: pickAllowed(
      record['dictionaryProviderId'],
      ALLOWED_DICTIONARY,
      DEFAULT_PROVIDER_SELECTION.dictionaryProviderId,
    ),
    grammarProviderId: pickAllowed(
      record['grammarProviderId'],
      ALLOWED_GRAMMAR,
      DEFAULT_PROVIDER_SELECTION.grammarProviderId,
    ),
    ttsProviderId: pickAllowed(
      record['ttsProviderId'],
      ALLOWED_TTS,
      DEFAULT_PROVIDER_SELECTION.ttsProviderId,
    ),
  };
}
