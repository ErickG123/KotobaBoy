import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { ReaderAnalysis, ReadingSource } from './models/reading-source.model';
import { ReadingSourceService } from './services/reading-source.service';
import {
  MAX_READING_TEXT_CHARS,
  identifyLocalText,
  normalizeReadingText,
} from './utils/reading-source.util';

@Component({
  selector: 'app-reading-sources-page',
  templateUrl: './reading-sources.page.html',
  styleUrl: './reading-sources.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadingSourcesPage {
  private readonly reader = inject(ReadingSourceService);
  protected readonly text = signal('');
  protected readonly source = signal<ReadingSource | null>(null);
  protected readonly analysis = signal<ReaderAnalysis | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly limit = MAX_READING_TEXT_CHARS;

  protected setText(event: Event): void {
    this.text.set((event.target as HTMLTextAreaElement).value);
    this.source.set(null);
    this.analysis.set(null);
  }

  protected async importText(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.error.set('');
    try {
      if (file.size > MAX_READING_TEXT_CHARS * 4)
        throw new Error('O arquivo excede o limite de tamanho.');
      const content = await file.text();
      if (content.length > MAX_READING_TEXT_CHARS)
        throw new Error('O arquivo excede 200.000 caracteres.');
      this.text.set(normalizeReadingText(content));
      this.source.set(await identifyLocalText(file.name, content));
      this.analysis.set(null);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      (event.target as HTMLInputElement).value = '';
    }
  }

  protected async analyze(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.analysis.set(null);
    try {
      const source = await identifyLocalText(
        this.source()?.displayName ?? 'Texto colado',
        this.text(),
      );
      this.source.set(source);
      this.analysis.set(await this.reader.analyze(this.text().slice(0, MAX_READING_TEXT_CHARS)));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }
}
