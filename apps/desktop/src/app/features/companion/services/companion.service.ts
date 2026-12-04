import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  CompanionContextBundle,
  CompanionDialog,
  CompanionDictionaryWord,
  CompanionProfile,
  CompanionToken,
} from '../models/companion.model';

@Injectable({ providedIn: 'root' })
export class CompanionService {
  private readonly tauri = inject(TauriBridgeService);

  recentDialogs(gameSha256: string): Promise<CompanionDialog[]> {
    return this.tauri.invoke('list_companion_dialogs', { gameSha256 });
  }

  profiles(): Promise<CompanionProfile[]> {
    return this.tauri.invoke('list_learner_profiles');
  }

  analyze(text: string): Promise<CompanionToken[]> {
    return this.tauri.invoke('analyze_japanese', { text });
  }

  grammar(
    text: string,
  ): Promise<{ matches: Array<{ original: string; alternativesPtBr: string[] }> }> {
    return this.tauri.invoke('analyze_japanese_grammar', { text });
  }

  dictionary(term: string): Promise<CompanionDictionaryWord[]> {
    return this.tauri.invoke('lookup_japanese_word', { term });
  }

  context(
    gameSha256: string,
    cursorDialogId: number,
    query: string,
  ): Promise<CompanionContextBundle> {
    return this.tauri.invoke('retrieve_story_context', {
      gameSha256,
      cursorDialogId,
      query: query.slice(0, 500),
    });
  }

  saveVocabulary(
    gameSha256: string,
    token: CompanionToken,
    phrase: string,
    dialogId: number,
  ): Promise<number> {
    return this.tauri.invoke('save_vocabulary', {
      gameSha256,
      surface: token.surface,
      lemma: token.lemma,
      reading: token.reading,
      sourcePhrase: phrase,
      sourceDialogId: dialogId,
    });
  }
}
