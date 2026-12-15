export type ProviderHealth = 'ready' | 'unavailable' | 'not-checked' | 'blocked';
export type ProviderExecution = 'in-process' | 'system-webview' | 'loopback-only' | 'declarative';

export interface ProviderRegistryEntry {
  id: string;
  name: string;
  domain: 'ocr' | 'translation' | 'dictionary' | 'grammar' | 'tts' | 'export' | 'game';
  health: ProviderHealth;
  execution: ProviderExecution;
  version: string | null;
  capabilities: string[];
  permissions: string[];
  note: string;
}

export interface ProviderRegistrySnapshot {
  ocrConfigured: boolean;
  dictionaryRelease: string | null;
  grammarRulesetVersion: string;
  ollamaModels: string[] | null;
  localJapaneseVoices: number | null;
}

export interface ProviderSelectionConfig {
  ocrProviderId: string;
  translationProviderId: string;
  dictionaryProviderId: string;
  grammarProviderId: string;
  ttsProviderId: string;
}
