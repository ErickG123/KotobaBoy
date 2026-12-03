import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { KanjiStrokeData } from '../models/kanji-stroke.model';
import type {
  KanjiHandwritingAttempt,
  KanjiHandwritingAttemptInput,
  KanjiHandwritingProfile,
} from '../models/kanji-handwriting-attempt.model';

@Injectable({ providedIn: 'root' })
export class KanjiHandwritingService {
  private readonly tauri = inject(TauriBridgeService);

  strokes(literal: string): Promise<KanjiStrokeData | null> {
    return this.tauri.invoke('lookup_kanji_strokes', { literal });
  }

  dictionaryEntry(literal: string): Promise<unknown> {
    return this.tauri.invoke('lookup_kanji', { literal });
  }

  profiles(): Promise<KanjiHandwritingProfile[]> {
    return this.tauri.invoke('list_learner_profiles');
  }

  saveAttempt(attempt: KanjiHandwritingAttemptInput): Promise<number> {
    return this.tauri.invoke('save_kanji_handwriting_attempt', { attempt });
  }

  attempts(profileId: string, literal: string): Promise<KanjiHandwritingAttempt[]> {
    return this.tauri.invoke('list_kanji_handwriting_attempts', { profileId, literal, limit: 20 });
  }

  deleteAttempt(profileId: string, attemptId: number): Promise<boolean> {
    return this.tauri.invoke('delete_kanji_handwriting_attempt', { profileId, attemptId });
  }
}
