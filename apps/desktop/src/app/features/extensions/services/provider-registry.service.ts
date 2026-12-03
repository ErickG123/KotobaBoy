import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';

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
}
