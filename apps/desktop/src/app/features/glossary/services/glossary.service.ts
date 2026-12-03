import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { GlossaryEntry, GlossaryEntryDraft } from '../models/glossary-entry.model';

@Injectable({ providedIn: 'root' })
export class GlossaryService {
  private readonly tauri = inject(TauriBridgeService);

  list(gameSha256: string | null): Promise<GlossaryEntry[]> {
    return this.tauri.invoke('list_glossary', { gameSha256 });
  }

  save(entry: GlossaryEntryDraft): Promise<number> {
    return this.tauri.invoke('save_glossary_entry', {
      entry: { ...entry, id: 0, updatedAt: 0 },
    });
  }

  remove(id: number): Promise<boolean> {
    return this.tauri.invoke('remove_glossary_entry', { id });
  }

  import(entries: GlossaryEntry[]): Promise<number> {
    return this.tauri.invoke('import_glossary_entries', { entries });
  }
}
