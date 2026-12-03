import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AppStateService } from '../../core/services/app-state.service';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import type {
  GlossaryEntry,
  GlossaryEntryDraft,
  GlossaryPackage,
} from './models/glossary-entry.model';
import { GlossaryService } from './services/glossary.service';
import {
  parseGlossaryCsv,
  parseGlossaryPackage,
  serializeGlossaryCsv,
} from './utils/glossary-package.util';

@Component({
  selector: 'app-glossary-page',
  imports: [KbIconComponent],
  templateUrl: './glossary.page.html',
  styleUrl: './glossary.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlossaryPage {
  protected readonly state = inject(AppStateService);
  private readonly glossary = inject(GlossaryService);
  protected readonly selectedGameSha256 = signal('');
  protected readonly entries = signal<GlossaryEntry[]>([]);
  protected readonly pendingImport = signal<GlossaryPackage | null>(null);
  protected readonly sourceTerm = signal('');
  protected readonly reading = signal('');
  protected readonly preferredTranslation = signal('');
  protected readonly aliases = signal('');
  protected readonly note = signal('');
  protected readonly excludeFromReview = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly selectedGame = computed(
    () => this.state.games().find((game) => game.sha256 === this.selectedGameSha256()) ?? null,
  );

  protected async setScope(event: Event): Promise<void> {
    this.selectedGameSha256.set((event.target as HTMLSelectElement).value);
    await this.refresh();
  }

  protected setText(
    field: 'sourceTerm' | 'reading' | 'preferredTranslation' | 'aliases' | 'note',
    event: Event,
  ): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    if (field === 'sourceTerm') this.sourceTerm.set(value);
    else if (field === 'reading') this.reading.set(value);
    else if (field === 'preferredTranslation') this.preferredTranslation.set(value);
    else if (field === 'aliases') this.aliases.set(value);
    else this.note.set(value);
  }

  protected setExclude(event: Event): void {
    this.excludeFromReview.set((event.target as HTMLInputElement).checked);
  }

  protected async save(): Promise<void> {
    const draft: GlossaryEntryDraft = {
      gameSha256: this.selectedGameSha256() || null,
      sourceTerm: this.sourceTerm().trim(),
      reading: this.reading().trim() || null,
      preferredTranslation: this.preferredTranslation().trim(),
      aliases: this.aliases()
        .split(',')
        .map((alias) => alias.trim())
        .filter(Boolean),
      note: this.note().trim() || null,
      excludeFromReview: this.excludeFromReview(),
    };
    this.busy.set(true);
    try {
      await this.glossary.save(draft);
      this.sourceTerm.set('');
      this.reading.set('');
      this.preferredTranslation.set('');
      this.aliases.set('');
      this.note.set('');
      this.excludeFromReview.set(false);
      this.error.set('');
      await this.refresh();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(entry: GlossaryEntry): Promise<void> {
    if (!window.confirm(`Remover “${entry.sourceTerm}” do glossário?`)) return;
    try {
      await this.glossary.remove(entry.id);
      await this.refresh();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async previewImport(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > 1_048_576) throw new Error('O arquivo deve ter no máximo 1 MiB.');
      const contents = await file.text();
      const isCsv = file.name.toLowerCase().endsWith('.csv') || file.type === 'text/csv';
      this.pendingImport.set(
        isCsv ? parseGlossaryCsv(contents) : parseGlossaryPackage(JSON.parse(contents) as unknown),
      );
      this.error.set('');
    } catch (error) {
      this.pendingImport.set(null);
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async confirmImport(): Promise<void> {
    const pending = this.pendingImport();
    if (!pending) return;
    this.busy.set(true);
    try {
      await this.glossary.import(pending.entries);
      this.pendingImport.set(null);
      await this.refresh();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected exportJson(): void {
    const data = new Blob(
      [JSON.stringify({ schemaVersion: 1, entries: this.entries() }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(data);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'kotobaboy-glossario.json';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected exportCsv(): void {
    try {
      const data = new Blob([serializeGlossaryCsv(this.entries())], {
        type: 'text/csv;charset=utf-8',
      });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'kotobaboy-glossario.csv';
      anchor.click();
      URL.revokeObjectURL(url);
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async refresh(): Promise<void> {
    this.busy.set(true);
    try {
      this.entries.set(await this.glossary.list(this.selectedGameSha256() || null));
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }
}
