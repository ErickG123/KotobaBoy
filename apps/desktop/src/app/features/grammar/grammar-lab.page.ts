import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppStateService } from '../../core/services/app-state.service';
import { GrammarService } from './services/grammar.service';
import type {
  GrammarAnalysis,
  GrammarDisplaySegment,
  GrammarMatch,
  GrammarNote,
  GrammarPattern,
} from './models/grammar.model';
import { buildGrammarDisplaySegments } from './utils/grammar-highlight.util';

@Component({
  selector: 'app-grammar-lab-page',
  imports: [RouterLink],
  templateUrl: './grammar-lab.page.html',
  styleUrl: './grammar-lab.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrammarLabPage {
  protected readonly state = inject(AppStateService);
  private readonly grammar = inject(GrammarService);
  protected readonly sourceText = signal('明日までに準備しとく。');
  protected readonly analysis = signal<GrammarAnalysis | null>(null);
  protected readonly notes = signal<GrammarNote[]>([]);
  protected readonly noteQuery = signal('');
  protected readonly selectedPatternId = signal('');
  protected readonly expandedText = signal('');
  protected readonly reading = signal('');
  protected readonly exampleText = signal('');
  protected readonly annotation = signal('');
  protected readonly favorite = signal(false);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly editingNoteId = signal<string | null>(null);
  protected readonly filteredNotes = computed(() => {
    const query = this.noteQuery().trim().toLocaleLowerCase();
    return this.notes().filter(
      (note) =>
        !query ||
        `${note.originalText} ${note.expandedText} ${note.annotation}`
          .toLocaleLowerCase()
          .includes(query),
    );
  });
  protected readonly selectedPattern = computed(
    () =>
      this.analysis()?.patterns.find((pattern) => pattern.id === this.selectedPatternId()) ?? null,
  );
  protected readonly displaySegments = computed(() => this.buildSegments());
  protected readonly speakerProfileQueryParams = computed(() => {
    const gameSha256 = this.state.activeGame()?.sha256;
    return gameSha256 ? { gameSha256 } : {};
  });

  constructor() {
    this.notes.set(this.grammar.notes());
  }

  protected setSource(event: Event): void {
    this.sourceText.set((event.target as HTMLTextAreaElement).value);
  }
  protected setNoteQuery(event: Event): void {
    this.noteQuery.set((event.target as HTMLInputElement).value);
  }
  protected setExpandedText(event: Event): void {
    this.expandedText.set((event.target as HTMLInputElement).value);
  }
  protected setReading(event: Event): void {
    this.reading.set((event.target as HTMLInputElement).value);
  }
  protected setExample(event: Event): void {
    this.exampleText.set((event.target as HTMLInputElement).value);
  }
  protected setAnnotation(event: Event): void {
    this.annotation.set((event.target as HTMLTextAreaElement).value);
  }
  protected setFavorite(event: Event): void {
    this.favorite.set((event.target as HTMLInputElement).checked);
  }

  protected async analyze(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const result = await this.grammar.analyze(this.sourceText());
      this.analysis.set(result);
      const first = result.matches[0];
      if (first) this.selectMatch(first);
      else this.selectedPatternId.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected selectMatch(match: GrammarMatch): void {
    this.selectedPatternId.set(match.patternId);
    this.expandedText.set(match.expansionProposal ?? '');
    this.exampleText.set(match.original);
    this.editingNoteId.set(null);
    this.reading.set('');
    this.annotation.set('');
    this.favorite.set(false);
  }

  protected selectPattern(pattern: GrammarPattern): void {
    this.selectedPatternId.set(pattern.id);
    this.expandedText.set('');
    this.exampleText.set('');
    this.editingNoteId.set(null);
  }

  protected saveNote(): void {
    const patternId = this.selectedPatternId();
    if (!patternId) {
      this.error.set('Selecione uma construção antes de salvar no caderno.');
      return;
    }
    const prior = this.notes().find((note) => note.id === this.editingNoteId());
    const now = new Date().toISOString();
    const note: GrammarNote = {
      id: prior?.id ?? crypto.randomUUID(),
      patternId,
      originalText: this.sourceText().slice(0, 4_000),
      expandedText: this.expandedText().slice(0, 512),
      reading: this.reading().slice(0, 512),
      exampleText: this.exampleText().slice(0, 2_000),
      annotation: this.annotation().slice(0, 2_000),
      favorite: this.favorite(),
      createdAt: prior?.createdAt ?? now,
      updatedAt: now,
    };
    try {
      this.grammar.save(note);
      this.notes.set(this.grammar.notes());
      this.editingNoteId.set(note.id);
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected editNote(note: GrammarNote): void {
    this.editingNoteId.set(note.id);
    this.selectedPatternId.set(note.patternId);
    this.sourceText.set(note.originalText);
    this.expandedText.set(note.expandedText);
    this.reading.set(note.reading);
    this.exampleText.set(note.exampleText);
    this.annotation.set(note.annotation);
    this.favorite.set(note.favorite);
  }

  protected removeNote(note: GrammarNote): void {
    if (!globalThis.confirm(`Excluir a anotação “${note.originalText.slice(0, 60)}”?`)) return;
    this.grammar.remove(note.id);
    this.notes.set(this.grammar.notes());
    if (this.editingNoteId() === note.id) this.editingNoteId.set(null);
  }

  protected exportNotes(): void {
    const payload = new Blob([JSON.stringify({ schemaVersion: 1, notes: this.notes() }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(payload);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kotobaboy-grammar-notebook.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  protected async importNotes(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      this.grammar.importFromJson(content);
      this.notes.set(this.grammar.notes());
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private buildSegments(): GrammarDisplaySegment[] {
    return buildGrammarDisplaySegments(this.sourceText(), this.analysis()?.matches ?? []);
  }
}
