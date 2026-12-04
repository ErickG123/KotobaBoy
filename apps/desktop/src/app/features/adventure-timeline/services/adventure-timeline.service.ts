import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  AdventureEvent,
  AdventureProfile,
  AdventureSessionSummary,
  ContextBookmarkInput,
  PersonalNoteInput,
  TimelineCursor,
} from '../models/adventure-timeline.model';

@Injectable({ providedIn: 'root' })
export class AdventureTimelineService {
  private readonly tauri = inject(TauriBridgeService);

  profiles(): Promise<AdventureProfile[]> {
    return this.tauri.invoke('list_learner_profiles');
  }

  list(args: {
    gameSha256: string | null;
    profileId: string | null;
    sessionId: string | null;
    search: string;
    cursor: TimelineCursor | null;
  }): Promise<AdventureEvent[]> {
    return this.tauri.invoke('list_adventure_timeline', {
      query: { ...args, limit: 100 },
    });
  }

  sessions(gameSha256: string | null): Promise<AdventureSessionSummary[]> {
    return this.tauri.invoke('list_adventure_sessions', { gameSha256, limit: 500 });
  }

  saveNote(note: PersonalNoteInput): Promise<number> {
    return this.tauri.invoke('save_personal_note', { note });
  }

  removeNote(profileId: string, id: number): Promise<boolean> {
    return this.tauri.invoke('remove_personal_note', { profileId, id });
  }

  saveBookmark(bookmark: ContextBookmarkInput): Promise<number> {
    return this.tauri.invoke('save_context_bookmark', { bookmark });
  }

  removeBookmark(profileId: string, id: number): Promise<boolean> {
    return this.tauri.invoke('remove_context_bookmark', { profileId, id });
  }
}
