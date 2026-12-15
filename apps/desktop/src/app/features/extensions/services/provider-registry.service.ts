import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { ProviderSelectionConfig } from '../models/provider-registry.model';
import {
  DEFAULT_PROVIDER_SELECTION,
  normalizeProviderSelection,
} from '../utils/provider-selection.util';

const SELECTION_STORAGE_KEY = 'kotobaboy.provider-selection.v1';

@Injectable({ providedIn: 'root' })
export class ProviderRegistryService {
  private readonly tauri = inject(TauriBridgeService);

  ocrConfigured(): Promise<boolean> {
    return this.tauri.invoke('ocr_status');
  }

  dictionaryRelease(): Promise<string | null> {
    return this.tauri.invoke('language_data_release');
  }

  grammarRulesetVersion(): Promise<string> {
    return this.tauri.invoke('grammar_ruleset_version');
  }

  localOllamaModels(): Promise<string[]> {
    return this.tauri.invoke('local_ollama_models');
  }

  getSelection(): ProviderSelectionConfig {
    try {
      const raw = globalThis.localStorage.getItem(SELECTION_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PROVIDER_SELECTION };
      return normalizeProviderSelection(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_PROVIDER_SELECTION };
    }
  }

  saveSelection(config: ProviderSelectionConfig): ProviderSelectionConfig {
    const normalized = normalizeProviderSelection(config);
    globalThis.localStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  }
}
