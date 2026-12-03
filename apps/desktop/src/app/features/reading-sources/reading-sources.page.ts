import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import type { ReaderAnalysis, ReadingSource } from './models/reading-source.model';
import { ReadingSourceService } from './services/reading-source.service';
import {
  MAX_READING_TEXT_CHARS,
  identifyLocalPng,
  identifyLocalText,
  normalizeReadingText,
} from './utils/reading-source.util';

@Component({
  selector: 'app-reading-sources-page',
  templateUrl: './reading-sources.page.html',
  styleUrl: './reading-sources.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadingSourcesPage implements OnDestroy {
  private generation = 0;
  private readonly reader = inject(ReadingSourceService);
  protected readonly text = signal('');
  protected readonly source = signal<ReadingSource | null>(null);
  protected readonly analysis = signal<ReaderAnalysis | null>(null);
  protected readonly busy = signal(false);
  protected readonly ocrRunning = signal(false);
  protected readonly error = signal('');
  protected readonly ocrElapsedMs = signal<number | null>(null);
  protected readonly canRunLocalOcr = this.reader.isDesktop;

  ngOnDestroy(): void {
    this.generation += 1;
    if (this.ocrRunning()) this.reader.cancelOcr();
  }
  protected readonly limit = MAX_READING_TEXT_CHARS;

  protected setText(event: Event): void {
    this.generation += 1;
    if (this.ocrRunning()) {
      this.reader.cancelOcr();
      this.ocrRunning.set(false);
      this.busy.set(false);
    }
    this.text.set((event.target as HTMLTextAreaElement).value);
    if (this.source()?.kind !== 'local-image') this.source.set(null);
    this.analysis.set(null);
  }

  protected async importText(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const generation = this.beginNewSource();
    this.error.set('');
    this.busy.set(true);
    try {
      if (file.size > MAX_READING_TEXT_CHARS * 4)
        throw new Error('O arquivo excede o limite de tamanho.');
      const content = await file.text();
      if (generation !== this.generation) return;
      if (content.length > MAX_READING_TEXT_CHARS)
        throw new Error('O arquivo excede 200.000 caracteres.');
      const source = await identifyLocalText(file.name, content);
      if (generation !== this.generation) return;
      this.text.set(normalizeReadingText(content));
      this.source.set(source);
      this.analysis.set(null);
      this.ocrElapsedMs.set(null);
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (generation === this.generation) this.busy.set(false);
      (event.target as HTMLInputElement).value = '';
    }
  }

  protected async importImage(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const generation = this.beginNewSource();
    this.error.set('');
    this.analysis.set(null);
    this.text.set('');
    this.ocrElapsedMs.set(null);
    this.busy.set(true);
    try {
      if (!this.canRunLocalOcr) throw new Error('OCR de imagem só está disponível no desktop.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (generation !== this.generation) return;
      const source = await identifyLocalPng(file.name, bytes);
      if (generation !== this.generation) return;
      this.source.set(source);
      this.ocrRunning.set(true);
      const result = await this.reader.recognizePng(bytes);
      if (generation !== this.generation) return;
      this.text.set(normalizeReadingText(result.text));
      this.ocrElapsedMs.set(result.elapsedMs);
      if (!this.text()) this.error.set('O OCR não reconheceu texto nesta imagem.');
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (generation === this.generation) {
        this.ocrRunning.set(false);
        this.busy.set(false);
      }
      (event.target as HTMLInputElement).value = '';
    }
  }

  protected cancelOcr(): void {
    if (!this.ocrRunning()) return;
    this.generation += 1;
    this.ocrRunning.set(false);
    this.busy.set(false);
    this.reader.cancelOcr();
  }

  protected async analyze(): Promise<void> {
    if (this.busy()) return;
    const generation = this.generation;
    this.busy.set(true);
    this.error.set('');
    this.analysis.set(null);
    try {
      const normalized = normalizeReadingText(this.text());
      const currentSource = this.source();
      if (currentSource?.kind !== 'local-image') {
        const source = await identifyLocalText(
          currentSource?.displayName ?? 'Texto colado',
          normalized,
        );
        if (generation !== this.generation) return;
        this.source.set(source);
      }
      this.text.set(normalized);
      const result = await this.reader.analyze(normalized);
      if (generation !== this.generation) return;
      this.analysis.set(result);
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }

  private beginNewSource(): number {
    this.generation += 1;
    if (this.ocrRunning()) this.reader.cancelOcr();
    this.ocrRunning.set(false);
    this.source.set(null);
    return this.generation;
  }
}
