import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { KanjiStrokeData } from '../models/kanji-stroke.model';

@Injectable({ providedIn: 'root' })
export class KanjiHandwritingService {
  private readonly tauri = inject(TauriBridgeService);

  strokes(literal: string): Promise<KanjiStrokeData | null> {
    return this.tauri.invoke('lookup_kanji_strokes', { literal });
  }

  dictionaryEntry(literal: string): Promise<unknown> {
    return this.tauri.invoke('lookup_kanji', { literal });
  }
}
