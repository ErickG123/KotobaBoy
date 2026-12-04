import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  GameCorpusAnalysis,
  GameRecommendationSnapshot,
} from '../models/game-recommendation.model';

@Injectable({ providedIn: 'root' })
export class GameRecommendationService {
  private readonly tauri = inject(TauriBridgeService);

  analyze(gameSha256: string): Promise<GameCorpusAnalysis> {
    return this.tauri.invoke('analyze_game_corpus', { gameSha256 });
  }

  downloadSnapshot(snapshot: GameRecommendationSnapshot): void {
    const filename = `kotobaboy-difficulty-${snapshot.corpus.gameSha256.slice(0, 12)}-snapshot.json`;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    globalThis.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
}
