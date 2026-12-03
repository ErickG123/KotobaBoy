import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  ComponentHealth,
  ComponentResourceUsage,
  ComponentRuntimeStatus,
} from '../models/component-manager.model';

@Injectable({ providedIn: 'root' })
export class ComponentManagerService {
  private readonly tauri = inject(TauriBridgeService);

  health(): Promise<ComponentHealth> {
    return this.tauri.invoke('health');
  }

  runtime(): Promise<ComponentRuntimeStatus> {
    return this.tauri.invoke('emulator_status');
  }

  ocrConfigured(): Promise<boolean> {
    return this.tauri.invoke('ocr_status');
  }

  languageRelease(): Promise<string | null> {
    return this.tauri.invoke('language_data_release');
  }

  resources(): Promise<ComponentResourceUsage> {
    return this.tauri.invoke('resource_usage');
  }

  localModels(): Promise<string[]> {
    return this.tauri.invoke('local_ollama_models');
  }
}
