import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { GameCorpusAnalysis } from '../models/game-recommendation.model';

@Injectable({ providedIn: 'root' })
export class GameRecommendationService {
  private readonly tauri = inject(TauriBridgeService);

  analyze(gameSha256: string): Promise<GameCorpusAnalysis> {
    return this.tauri.invoke('analyze_game_corpus', { gameSha256 });
  }
}
