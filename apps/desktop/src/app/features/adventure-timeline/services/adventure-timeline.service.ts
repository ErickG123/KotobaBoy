import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  AdventureEvent,
  AdventureProfile,
  ContextBookmarkInput,
  PersonalNoteInput,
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
    search: string;
    beforeAt: number | null;
    beforeId: string | null;
  }): Promise<AdventureEvent[]> {
    return this.tauri.invoke('list_adventure_timeline', { ...args, limit: 100 });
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
