import { Injectable, computed, inject, signal } from '@angular/core';
import type { BackendConnectionState, HealthResponse } from '../models/health.model';
import type { GameSummary, RomIdentity } from '../../shared/models/game.model';
import type { VocabularyItem } from '../../shared/models/vocabulary.model';
import { TauriBridgeService } from './tauri-bridge.service';

@Injectable({ providedIn: 'root' })
export class AppStateService {
  private readonly tauri = inject(TauriBridgeService);

  readonly backend = signal<BackendConnectionState>('checking');
  readonly health = signal<HealthResponse | null>(null);
  readonly games = signal<GameSummary[]>([]);
  readonly activeRom = signal<RomIdentity | null>(null);
  readonly activeRomSession = signal(0);
  readonly emulatorPaused = signal(false);
  readonly ocrReady = signal(false);
  readonly dictionaryRelease = signal<string | null>(null);
  readonly vocabularyItems = signal<VocabularyItem[]>([]);
  readonly lastError = signal('');

  readonly activeGame = computed(() => {
    const rom = this.activeRom();
    if (!rom) return null;
    return this.games().find((g) => g.sha256 === rom.sha256) ?? null;
  });

  readonly libraryCount = computed(() => this.games().length);
  readonly vocabularyCount = computed(() => this.vocabularyItems().length);

  setActiveRom(rom: RomIdentity): void {
    this.activeRomSession.update((session) => session + 1);
    this.activeRom.set(rom);
  }

  invalidateActiveRomSession(): void {
    this.activeRomSession.update((session) => session + 1);
  }

  async initialize(): Promise<void> {
    if (!this.tauri.isDesktop) {
      this.backend.set('browser');
      return;
    }
    try {
      const health = await this.tauri.invoke<HealthResponse>('health');
      this.health.set(health);
      this.backend.set('desktop');
      this.ocrReady.set(health.services.ocr === 'ready');
      await Promise.all([
        this.refreshLibrary(),
        this.refreshVocabulary(),
        this.refreshLanguageRelease(),
      ]);
    } catch {
      this.backend.set('error');
    }
  }

  async refreshLibrary(): Promise<void> {
    if (!this.tauri.isDesktop) return;
    try {
      this.games.set(await this.tauri.invoke<GameSummary[]>('library_games'));
    } catch (error) {
      this.lastError.set(error instanceof Error ? error.message : String(error));
    }
  }

  async refreshVocabulary(): Promise<void> {
    if (!this.tauri.isDesktop) return;
    try {
      this.vocabularyItems.set(await this.tauri.invoke<VocabularyItem[]>('list_vocabulary'));
    } catch {
      /* Vocabulary list may be unavailable until initialized. */
    }
  }

  async refreshLanguageRelease(): Promise<void> {
    if (!this.tauri.isDesktop) return;
    try {
      this.dictionaryRelease.set(await this.tauri.invoke<string | null>('language_data_release'));
    } catch {
      this.dictionaryRelease.set(null);
    }
  }
}
