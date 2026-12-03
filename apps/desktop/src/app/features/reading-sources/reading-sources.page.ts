import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import type {
  ReaderAnalysis,
  ReaderToken,
  ReaderTranslation,
  ReadingCapture,
  ReadingImagePage,
  ReadingImageRegion,
  ReadingImageSelection,
  ReadingPosition,
  ReadingPositionInput,
  ReadingProfile,
  ReadingSource,
} from './models/reading-source.model';
import { JapaneseTtsService } from '../emulator/public-api';
import { StudyService } from '../study/public-api';
import { ReadingSourceService } from './services/reading-source.service';
import { renderCbzAsPngPages } from './utils/cbz-reading-source.util';
import { readLocalEpubText } from './utils/epub-reading-source.util';
import { renderPdfAsPngPages } from './utils/pdf-reading-source.util';
import {
  MAX_READING_TEXT_CHARS,
  extractStudySourceContext,
  identifyLocalPng,
  identifyLocalText,
  moveImageSelection,
  normalizeReadingText,
  resizeImageSelection,
  readingEditionHash,
  selectionFromDrag,
} from './utils/reading-source.util';

@Component({
  selector: 'app-reading-sources-page',
  templateUrl: './reading-sources.page.html',
  styleUrl: './reading-sources.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadingSourcesPage implements OnInit, OnDestroy {
  private generation = 0;
  private readerSpeechActive = false;
  private activeTranslationRequestId: string | null = null;
  private translationModelsRequest = 0;
  private captureHistoryRequest = 0;
  private nextRegionId = 1;
  private positionSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private sourceImportAbortController: AbortController | null = null;
  private pendingPositionSave: ReadingPositionInput | null = null;
  private selectionPointerStart: [number, number] | null = null;
  private activeRegionBeforeDrag: number | null = null;
  private readonly reader = inject(ReadingSourceService);
  private readonly study = inject(StudyService);
  private readonly tts = inject(JapaneseTtsService);
  protected readonly ttsVoices = this.tts.voices;
  protected readonly ttsPlayback = this.tts.playback;
  protected readonly selectedTtsVoiceId = signal('');
  protected readonly audioError = signal('');
  protected readonly translationOptIn = signal(false);
  protected readonly translationModelsLoading = signal(false);
  protected readonly translationModels = signal<string[]>([]);
  protected readonly selectedTranslationModel = signal('');
  protected readonly translationBusy = signal(false);
  protected readonly translationResult = signal<ReaderTranslation | null>(null);
  protected readonly translationError = signal('');
  protected readonly text = signal('');
  protected readonly source = signal<ReadingSource | null>(null);
  protected readonly imagePages = signal<ReadingImagePage[]>([]);
  protected readonly imagePageIndex = signal(0);
  protected readonly editionHash = signal('');
  protected readonly imageSelection = signal<ReadingImageSelection | null>(null);
  protected readonly imageRegions = signal<ReadingImageRegion[]>([]);
  protected readonly activeRegionId = signal<number | null>(null);
  protected readonly readingDirection = signal<'ltr' | 'rtl'>('rtl');
  protected readonly pageZoom = signal(1);
  protected readonly naturalPageWidth = signal(0);
  protected readonly analysis = signal<ReaderAnalysis | null>(null);
  protected readonly busy = signal(false);
  protected readonly ocrRunning = signal(false);
  protected readonly error = signal('');
  protected readonly ocrElapsedMs = signal<number | null>(null);
  protected readonly canRunLocalOcr = this.reader.isDesktop;
  protected readonly profiles = signal<ReadingProfile[]>([]);
  protected readonly selectedProfileId = signal('');
  protected readonly savedCaptures = signal<ReadingCapture[]>([]);
  protected readonly captureMessage = signal('');
  protected readonly selectedStudyToken = signal<ReaderToken | null>(null);
  protected readonly studyCardFront = signal('');
  protected readonly studyCardBack = signal('');
  protected readonly studyCardSourceText = signal('');
  protected readonly includeStudyCardSource = signal(false);
  protected readonly studyCardSaving = signal(false);
  protected readonly studyCardMessage = signal('');

  ngOnInit(): void {
    if (this.reader.isDesktop) void this.loadProfiles();
  }

  ngOnDestroy(): void {
    this.generation += 1;
    this.sourceImportAbortController?.abort();
    this.sourceImportAbortController = null;
    if (this.ocrRunning()) this.reader.cancelOcr();
    if (this.readerSpeechActive) this.tts.cancel();
    this.cancelReaderTranslation();
    this.flushReadingPositionSave();
    this.releaseImagePages();
  }
  protected readonly limit = MAX_READING_TEXT_CHARS;

  protected setText(event: Event): void {
    this.generation += 1;
    this.cancelReaderTranslation();
    if (this.ocrRunning()) {
      this.reader.cancelOcr();
      this.ocrRunning.set(false);
      this.busy.set(false);
    }
    this.text.set((event.target as HTMLTextAreaElement).value);
    if (this.source()?.kind !== 'local-image') this.source.set(null);
    this.analysis.set(null);
    this.translationResult.set(null);
    this.cancelStudyCardDraft();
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

  protected async importImages(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).sort((left, right) =>
      left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' }),
    );
    if (!files.length) return;
    const generation = this.beginNewSource();
    this.error.set('');
    this.analysis.set(null);
    this.text.set('');
    this.ocrElapsedMs.set(null);
    this.busy.set(true);
    const pages: ReadingImagePage[] = [];
    let pagesAdopted = false;
    try {
      if (!this.canRunLocalOcr) throw new Error('OCR de imagem só está disponível no desktop.');
      if (files.length > 50) throw new Error('Selecione no máximo 50 páginas PNG.');
      const totalBytes = files.reduce((total, file) => total + file.size, 0);
      if (totalBytes > 64 * 1024 * 1024)
        throw new Error('O conjunto de páginas PNG excede 64 MiB.');
      for (const file of files) {
        if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name}: limite de 8 MiB excedido.`);
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (generation !== this.generation) return;
        const pageSource = await identifyLocalPng(file.name, bytes);
        if (generation !== this.generation) return;
        pages.push({ source: pageSource, bytes, objectUrl: URL.createObjectURL(file) });
      }
      const editionHash = await readingEditionHash(pages.map((page) => page.source.contentHash));
      if (generation !== this.generation) return;
      const savedPosition = await this.loadReadingPosition(this.selectedProfileId(), editionHash);
      if (generation !== this.generation) return;
      const restoredIndex =
        savedPosition && savedPosition.pageIndex < pages.length ? savedPosition.pageIndex : 0;
      this.editionHash.set(editionHash);
      this.imagePages.set(pages);
      pagesAdopted = true;
      this.imagePageIndex.set(restoredIndex);
      this.readingDirection.set(savedPosition?.direction ?? 'rtl');
      this.pageZoom.set((savedPosition?.zoomPercent ?? 100) / 100);
      this.source.set(pages[restoredIndex].source);
      this.ocrRunning.set(true);
      const result = await this.reader.recognizePng(pages[restoredIndex].bytes);
      if (generation !== this.generation) return;
      this.text.set(normalizeReadingText(result.text));
      this.ocrElapsedMs.set(result.elapsedMs);
      if (!this.text()) this.error.set('O OCR não reconheceu texto nesta imagem.');
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (!pagesAdopted) {
        for (const page of pages) URL.revokeObjectURL(page.objectUrl);
      }
      if (generation === this.generation) {
        this.ocrRunning.set(false);
        this.busy.set(false);
      }
      input.value = '';
    }
  }

  protected importPdf(event: Event): Promise<void> {
    return this.importPagedDocument(event, renderPdfAsPngPages, 'PDF');
  }

  protected importCbz(event: Event): Promise<void> {
    return this.importPagedDocument(event, renderCbzAsPngPages, 'CBZ');
  }

  protected async importEpub(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const generation = this.beginNewSource();
    const abortController = new AbortController();
    this.sourceImportAbortController = abortController;
    this.error.set('');
    this.analysis.set(null);
    this.text.set('');
    this.ocrElapsedMs.set(null);
    this.busy.set(true);
    try {
      const extractedText = await readLocalEpubText(file, abortController.signal);
      if (generation !== this.generation) return;
      const source = await identifyLocalText(file.name, extractedText);
      if (generation !== this.generation) return;
      this.text.set(extractedText);
      this.source.set(source);
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (generation === this.generation) this.busy.set(false);
      if (this.sourceImportAbortController === abortController)
        this.sourceImportAbortController = null;
      input.value = '';
    }
  }

  private async importPagedDocument(
    event: Event,
    renderPages: typeof renderPdfAsPngPages,
    documentType: 'PDF' | 'CBZ',
  ): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const generation = this.beginNewSource();
    this.error.set('');
    this.analysis.set(null);
    this.text.set('');
    this.ocrElapsedMs.set(null);
    this.busy.set(true);
    let pages: ReadingImagePage[] = [];
    let pagesAdopted = false;
    const abortController = new AbortController();
    this.sourceImportAbortController = abortController;
    try {
      if (!this.canRunLocalOcr)
        throw new Error(`A leitura de ${documentType} requer o aplicativo desktop.`);
      pages = await renderPages(file, abortController.signal);
      if (generation !== this.generation) return;
      const editionHash = await readingEditionHash(pages.map((page) => page.source.contentHash));
      if (generation !== this.generation) return;
      const savedPosition = await this.loadReadingPosition(this.selectedProfileId(), editionHash);
      if (generation !== this.generation) return;
      const restoredIndex =
        savedPosition && savedPosition.pageIndex < pages.length ? savedPosition.pageIndex : 0;
      this.editionHash.set(editionHash);
      this.imagePages.set(pages);
      pagesAdopted = true;
      this.imagePageIndex.set(restoredIndex);
      this.readingDirection.set(savedPosition?.direction ?? 'rtl');
      this.pageZoom.set((savedPosition?.zoomPercent ?? 100) / 100);
      this.source.set(pages[restoredIndex].source);
      this.ocrRunning.set(true);
      const result = await this.reader.recognizePng(pages[restoredIndex].bytes);
      if (generation !== this.generation) return;
      this.text.set(normalizeReadingText(result.text));
      this.ocrElapsedMs.set(result.elapsedMs);
      if (!this.text())
        this.error.set(`O OCR não reconheceu texto nesta página do ${documentType}.`);
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (!pagesAdopted) {
        for (const page of pages) URL.revokeObjectURL(page.objectUrl);
      }
      if (generation === this.generation) {
        this.ocrRunning.set(false);
        this.busy.set(false);
      }
      if (this.sourceImportAbortController === abortController)
        this.sourceImportAbortController = null;
      input.value = '';
    }
  }

  protected currentImagePage(): ReadingImagePage | null {
    return this.imagePages()[this.imagePageIndex()] ?? null;
  }

  protected pageImageWidth(): number | null {
    const naturalWidth = this.naturalPageWidth();
    return naturalWidth ? Math.min(1600, Math.min(760, naturalWidth) * this.pageZoom()) : null;
  }

  protected onPageImageLoad(event: Event): void {
    this.naturalPageWidth.set((event.target as HTMLImageElement).naturalWidth);
  }

  protected zoomPage(offset: -1 | 1): void {
    this.pageZoom.update((zoom) => Math.min(2.5, Math.max(0.5, zoom + offset * 0.25)));
    this.queueReadingPositionSave();
  }

  protected fitPage(): void {
    this.pageZoom.set(1);
    this.queueReadingPositionSave();
  }

  protected handlePageKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const nextKey = this.readingDirection() === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    this.changeImagePage(event.key === nextKey ? 1 : -1);
  }

  protected beginRegionSelection(event: PointerEvent): void {
    if (event.button !== 0 || this.busy()) return;
    if (this.imageRegions().length >= 32) {
      this.error.set('Esta página já tem 32 regiões. Remova uma antes de adicionar outra.');
      return;
    }
    const stage = event.currentTarget as HTMLDivElement;
    const position = this.pointerPosition(event, stage);
    this.activeRegionBeforeDrag = this.activeRegionId();
    this.activeRegionId.set(null);
    this.selectionPointerStart = position;
    this.imageSelection.set(selectionFromDrag(...position, ...position));
    stage.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  protected updateRegionSelection(event: PointerEvent): void {
    if (!this.selectionPointerStart) return;
    const stage = event.currentTarget as HTMLDivElement;
    const [endX, endY] = this.pointerPosition(event, stage);
    this.imageSelection.set(selectionFromDrag(...this.selectionPointerStart, endX, endY));
  }

  protected finishRegionSelection(event: PointerEvent): void {
    if (!this.selectionPointerStart) return;
    this.updateRegionSelection(event);
    this.selectionPointerStart = null;
    const selection = this.imageSelection();
    if (!selection || selection.width < 0.005 || selection.height < 0.005) {
      this.cancelRegionDrag();
      this.error.set('Arraste para selecionar uma região maior da página.');
      return;
    }
    this.addImageRegion(selection);
    this.activeRegionBeforeDrag = null;
    this.error.set('');
  }

  protected handleSelectionKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && (this.imageSelection() || this.imageRegions().length > 0)) {
      event.preventDefault();
      event.stopPropagation();
      this.clearImageSelection();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (this.imageRegions().length >= 32) {
        this.error.set('Esta página já tem 32 regiões. Remova uma antes de adicionar outra.');
        return;
      }
      this.addImageRegion({ left: 0.25, top: 0.25, width: 0.5, height: 0.5 });
      this.error.set('');
      return;
    }
    const selection = this.imageSelection();
    if (!selection || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
      return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? 0.05 : 0.01;
    const horizontal = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0;
    const vertical = event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0;
    const updated = event.shiftKey
      ? resizeImageSelection(selection, horizontal, vertical)
      : moveImageSelection(selection, horizontal, vertical);
    this.imageSelection.set(updated);
    this.imageRegions.update((regions) =>
      regions.map((region) =>
        region.id === this.activeRegionId() ? { ...region, selection: updated } : region,
      ),
    );
  }

  protected clearImageSelection(): void {
    this.selectionPointerStart = null;
    this.activeRegionBeforeDrag = null;
    this.imageSelection.set(null);
    this.imageRegions.set([]);
    this.activeRegionId.set(null);
  }

  protected cancelRegionDrag(): void {
    this.selectionPointerStart = null;
    const previousId = this.activeRegionBeforeDrag;
    this.activeRegionBeforeDrag = null;
    this.activeRegionId.set(previousId);
    const previous = this.imageRegions().find((region) => region.id === previousId);
    this.imageSelection.set(previous?.selection ?? null);
  }

  protected selectImageRegion(region: ReadingImageRegion): void {
    this.activeRegionId.set(region.id);
    this.imageSelection.set(region.selection);
  }

  protected moveImageRegion(regionId: number, offset: -1 | 1): void {
    this.imageRegions.update((regions) => {
      const index = regions.findIndex((region) => region.id === regionId);
      const destination = index + offset;
      if (index < 0 || destination < 0 || destination >= regions.length) return regions;
      const ordered = [...regions];
      const current = ordered[index];
      const target = ordered[destination];
      if (!current || !target) return regions;
      ordered[index] = target;
      ordered[destination] = current;
      return ordered;
    });
  }

  protected removeImageRegion(regionId: number): void {
    const regions = this.imageRegions().filter((region) => region.id !== regionId);
    this.imageRegions.set(regions);
    if (this.activeRegionId() !== regionId) return;
    const next = regions[0] ?? null;
    this.activeRegionId.set(next?.id ?? null);
    this.imageSelection.set(next?.selection ?? null);
  }

  protected async recognizeSelectedRegion(): Promise<void> {
    const page = this.currentImagePage();
    const region = this.imageRegions().find((item) => item.id === this.activeRegionId());
    if (!page || !region || this.busy() || !this.canRunLocalOcr) return;
    const generation = this.generation;
    this.busy.set(true);
    this.ocrRunning.set(true);
    this.error.set('');
    try {
      const crop = await this.reader.cropPng(page.bytes, region.selection);
      if (generation !== this.generation) return;
      const result = await this.reader.recognizePng(crop);
      if (generation !== this.generation) return;
      const recognized = normalizeReadingText(result.text);
      this.text.set(recognized);
      this.ocrElapsedMs.set(result.elapsedMs);
      this.analysis.set(null);
      if (!recognized) this.error.set('O OCR não reconheceu texto nesta região.');
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (generation === this.generation) {
        this.ocrRunning.set(false);
        this.busy.set(false);
      }
    }
  }

  protected async recognizeImageRegions(): Promise<void> {
    const page = this.currentImagePage();
    const regions = this.imageRegions();
    if (!page || regions.length < 2 || this.busy() || !this.canRunLocalOcr) return;
    const generation = this.generation;
    this.busy.set(true);
    this.ocrRunning.set(true);
    this.error.set('');
    try {
      const recognized: string[] = [];
      let totalElapsedMs = 0;
      for (const region of regions) {
        const crop = await this.reader.cropPng(page.bytes, region.selection);
        if (generation !== this.generation) return;
        const result = await this.reader.recognizePng(crop);
        if (generation !== this.generation) return;
        recognized.push(normalizeReadingText(result.text));
        totalElapsedMs += result.elapsedMs;
        if (recognized.join('\n').length > MAX_READING_TEXT_CHARS) {
          throw new Error('O texto combinado das regiões excede 200.000 caracteres.');
        }
      }
      this.text.set(recognized.filter(Boolean).join('\n'));
      this.analysis.set(null);
      this.ocrElapsedMs.set(totalElapsedMs);
      if (!this.text()) this.error.set('O OCR não reconheceu texto nas regiões selecionadas.');
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (generation === this.generation) {
        this.ocrRunning.set(false);
        this.busy.set(false);
      }
    }
  }

  protected changeImagePage(offset: -1 | 1): void {
    const pages = this.imagePages();
    const nextIndex = this.imagePageIndex() + offset;
    if (nextIndex < 0 || nextIndex >= pages.length) return;
    if (this.ocrRunning()) this.reader.cancelOcr();
    this.generation += 1;
    this.ocrRunning.set(false);
    this.busy.set(false);
    this.imagePageIndex.set(nextIndex);
    this.clearImageSelection();
    this.source.set(pages[nextIndex].source);
    this.text.set('');
    this.analysis.set(null);
    this.error.set('');
    this.ocrElapsedMs.set(null);
    this.queueReadingPositionSave();
  }

  protected setReadingDirection(event: Event): void {
    this.readingDirection.set((event.target as HTMLSelectElement).value === 'ltr' ? 'ltr' : 'rtl');
    this.queueReadingPositionSave();
  }

  protected cancelOcr(): void {
    if (!this.ocrRunning()) return;
    this.generation += 1;
    this.ocrRunning.set(false);
    this.busy.set(false);
    this.reader.cancelOcr();
  }

  protected async recognizeCurrentPage(): Promise<void> {
    const page = this.currentImagePage();
    if (!page || this.busy() || !this.canRunLocalOcr) return;
    const generation = this.generation;
    this.busy.set(true);
    this.ocrRunning.set(true);
    this.error.set('');
    try {
      const result = await this.reader.recognizePng(page.bytes);
      if (generation !== this.generation) return;
      this.text.set(normalizeReadingText(result.text));
      this.ocrElapsedMs.set(result.elapsedMs);
      this.analysis.set(null);
      if (!this.text()) this.error.set('O OCR não reconheceu texto nesta imagem.');
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (generation === this.generation) {
        this.ocrRunning.set(false);
        this.busy.set(false);
      }
    }
  }

  protected async analyze(): Promise<void> {
    if (this.busy()) return;
    this.cancelReaderTranslation();
    this.translationResult.set(null);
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
      this.cancelStudyCardDraft();
    } catch (error) {
      if (generation === this.generation)
        this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }

  protected prepareStudyCard(token: ReaderToken): void {
    this.cancelReaderTranslation();
    this.translationResult.set(null);
    this.translationError.set('');
    this.selectedStudyToken.set(token);
    this.studyCardFront.set(token.surface);
    this.studyCardBack.set('');
    this.studyCardSourceText.set(
      extractStudySourceContext(this.text(), token.startUtf16, token.endUtf16) ?? '',
    );
    this.includeStudyCardSource.set(false);
    this.studyCardMessage.set('');
  }

  protected selectTtsVoice(event: Event): void {
    this.selectedTtsVoiceId.set((event.target as HTMLSelectElement).value);
  }

  protected async speakToken(token: ReaderToken): Promise<void> {
    const voiceId = this.selectedTtsVoiceId() || this.ttsVoices()[0]?.id;
    if (!voiceId) {
      this.audioError.set('Nenhuma voz japonesa local está disponível.');
      return;
    }
    this.audioError.set('');
    this.readerSpeechActive = true;
    try {
      await this.tts.speak({
        text: token.surface,
        voiceId,
        rate: 0.85,
        volume: this.tts.mixerPreferences().ttsVolume,
        repeatCount: 1,
        repeatDelayMs: 0,
      });
    } catch (error) {
      this.audioError.set(error instanceof Error ? error.message : 'A voz local falhou.');
    } finally {
      this.readerSpeechActive = false;
    }
  }

  protected cancelSpeech(): void {
    if (!this.readerSpeechActive) return;
    this.readerSpeechActive = false;
    this.tts.cancel();
    this.audioError.set('Reprodução interrompida.');
  }

  protected async setReaderTranslationOptIn(event: Event): Promise<void> {
    const request = ++this.translationModelsRequest;
    const checked = (event.target as HTMLInputElement).checked;
    this.translationOptIn.set(checked);
    this.translationResult.set(null);
    this.translationError.set('');
    if (!checked) {
      this.translationModelsLoading.set(false);
      this.translationModels.set([]);
      this.selectedTranslationModel.set('');
      this.cancelReaderTranslation();
      return;
    }
    this.translationModelsLoading.set(true);
    try {
      const models = await this.reader.translationModels();
      if (this.translationOptIn() && request === this.translationModelsRequest) {
        this.translationModels.set(models);
        this.selectedTranslationModel.set(models[0] ?? '');
      }
    } catch (error) {
      if (request === this.translationModelsRequest) {
        this.translationError.set(
          error instanceof Error ? error.message : 'O provedor local não está disponível.',
        );
      }
    } finally {
      if (request === this.translationModelsRequest) this.translationModelsLoading.set(false);
    }
  }

  protected selectTranslationModel(event: Event): void {
    this.selectedTranslationModel.set((event.target as HTMLSelectElement).value);
    this.translationResult.set(null);
  }

  protected async translateReaderToken(token: ReaderToken): Promise<void> {
    const model = this.selectedTranslationModel();
    if (!this.canRunLocalOcr || !this.translationOptIn() || !model || this.translationBusy())
      return;
    const sourceText = this.text();
    const sentence = extractStudySourceContext(sourceText, token.startUtf16, token.endUtf16);
    if (!sentence) {
      this.translationError.set('Não foi possível obter a sentença deste token.');
      return;
    }
    this.cancelReaderTranslation();
    const requestId = crypto.randomUUID();
    const sourceGeneration = this.generation;
    this.activeTranslationRequestId = requestId;
    this.translationBusy.set(true);
    this.translationError.set('');
    this.translationResult.set(null);
    try {
      const result = await this.reader.translateLocally(sentence, model, requestId);
      if (
        requestId === this.activeTranslationRequestId &&
        sourceGeneration === this.generation &&
        sourceText === this.text()
      ) {
        this.translationResult.set(result);
      }
    } catch (error) {
      if (requestId === this.activeTranslationRequestId) {
        this.translationError.set(
          error instanceof Error ? error.message : 'A tradução local falhou.',
        );
      }
    } finally {
      if (requestId === this.activeTranslationRequestId) {
        this.activeTranslationRequestId = null;
        this.translationBusy.set(false);
      }
    }
  }

  protected cancelReaderTranslation(): void {
    const requestId = this.activeTranslationRequestId;
    if (!requestId) return;
    this.activeTranslationRequestId = null;
    this.translationBusy.set(false);
    void this.reader.cancelTranslation(requestId).catch(() => undefined);
  }

  protected setStudyCardFront(event: Event): void {
    this.studyCardFront.set((event.target as HTMLInputElement).value);
  }

  protected setStudyCardBack(event: Event): void {
    this.studyCardBack.set((event.target as HTMLTextAreaElement).value);
  }

  protected setStudyCardSourceText(event: Event): void {
    this.studyCardSourceText.set((event.target as HTMLTextAreaElement).value);
  }

  protected setIncludeStudyCardSource(event: Event): void {
    this.includeStudyCardSource.set((event.target as HTMLInputElement).checked);
  }

  protected cancelStudyCardDraft(): void {
    this.selectedStudyToken.set(null);
    this.studyCardFront.set('');
    this.studyCardBack.set('');
    this.studyCardSourceText.set('');
    this.includeStudyCardSource.set(false);
    this.studyCardMessage.set('');
  }

  protected async saveStudyCard(): Promise<void> {
    const profileId = this.selectedProfileId();
    const front = this.studyCardFront().trim();
    const back = this.studyCardBack().trim();
    if (!this.canRunLocalOcr || !profileId || !front || !back || this.studyCardSaving()) return;
    this.studyCardSaving.set(true);
    this.studyCardMessage.set('');
    try {
      await this.study.saveCard({
        profileId,
        cardType: 'word',
        front,
        back,
        sourceText: this.includeStudyCardSource()
          ? this.studyCardSourceText().trim() || null
          : null,
        gameSha256: null,
        dialogId: null,
        createdAt: Math.floor(Date.now() / 1000),
      });
      this.cancelStudyCardDraft();
      this.studyCardMessage.set('Cartão salvo no perfil de estudo.');
    } catch (error) {
      this.studyCardMessage.set(
        error instanceof Error ? error.message : 'Não foi possível salvar o cartão.',
      );
    } finally {
      this.studyCardSaving.set(false);
    }
  }

  protected async selectProfile(event: Event): Promise<void> {
    const profileId = (event.target as HTMLSelectElement).value;
    this.selectedProfileId.set(profileId);
    this.captureMessage.set('');
    await this.loadCaptures(profileId);
    await this.restoreCurrentReadingPosition(profileId);
  }

  protected async saveCapture(): Promise<void> {
    const profileId = this.selectedProfileId();
    const current = this.source();
    const snapshot = normalizeReadingText(this.text());
    if (!profileId || !current || !snapshot.trim() || this.busy()) return;
    this.busy.set(true);
    this.captureMessage.set('');
    try {
      await this.reader.saveCapture({
        profileId,
        sourceKind: current.kind,
        contentHash: current.contentHash,
        displayName: current.displayName,
        textSnapshot: snapshot,
        createdAt: Math.floor(Date.now() / 1000),
      });
      await this.loadCaptures(profileId);
      this.captureMessage.set('Texto salvo neste perfil. A imagem original não foi salva.');
    } catch (error) {
      this.captureMessage.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected reopenCapture(capture: ReadingCapture): void {
    this.beginNewSource();
    this.text.set(capture.textSnapshot);
    this.source.set({
      sourceId: capture.contentHash,
      kind: capture.sourceKind,
      displayName: capture.displayName,
      contentHash: capture.contentHash,
      characterCount: capture.textSnapshot.length,
      capabilities: {
        textAnalysis: true,
        frames: false,
        replay: false,
        ocr: capture.sourceKind === 'local-image',
      },
    });
    this.analysis.set(null);
    this.error.set('');
    this.ocrElapsedMs.set(null);
  }

  protected async deleteCapture(capture: ReadingCapture): Promise<void> {
    const profileId = this.selectedProfileId();
    if (
      !profileId ||
      !window.confirm(`Excluir “${capture.displayName}” do histórico deste perfil?`)
    )
      return;
    try {
      await this.reader.deleteCapture(profileId, capture.id);
      await this.loadCaptures(profileId);
      this.captureMessage.set('Captura excluída do histórico.');
    } catch (error) {
      this.captureMessage.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async loadProfiles(): Promise<void> {
    try {
      const profiles = await this.reader.profiles();
      this.profiles.set(profiles);
      const selected = profiles[0]?.id ?? '';
      this.selectedProfileId.set(selected);
      await this.loadCaptures(selected);
      await this.restoreCurrentReadingPosition(selected);
    } catch (error) {
      this.captureMessage.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async loadCaptures(profileId: string): Promise<void> {
    const request = ++this.captureHistoryRequest;
    if (!profileId) {
      this.savedCaptures.set([]);
      return;
    }
    try {
      const captures = await this.reader.captures(profileId);
      if (request === this.captureHistoryRequest && profileId === this.selectedProfileId())
        this.savedCaptures.set(captures);
    } catch (error) {
      this.captureMessage.set(error instanceof Error ? error.message : String(error));
    }
  }

  private beginNewSource(): number {
    this.generation += 1;
    this.cancelReaderTranslation();
    this.cancelStudyCardDraft();
    this.sourceImportAbortController?.abort();
    this.sourceImportAbortController = null;
    if (this.ocrRunning()) this.reader.cancelOcr();
    this.ocrRunning.set(false);
    this.busy.set(false);
    this.releaseImagePages();
    this.editionHash.set('');
    this.clearImageSelection();
    this.source.set(null);
    return this.generation;
  }

  private async loadReadingPosition(
    profileId: string,
    editionHash: string,
  ): Promise<ReadingPosition | null> {
    if (!profileId || !this.canRunLocalOcr) return null;
    try {
      return await this.reader.readingPosition(profileId, editionHash);
    } catch (error) {
      this.captureMessage.set(
        `A posição anterior não pôde ser carregada: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  private async restoreCurrentReadingPosition(profileId: string): Promise<void> {
    const editionHash = this.editionHash();
    if (!profileId || !editionHash || !this.imagePages().length) return;
    const request = this.generation;
    const position = await this.loadReadingPosition(profileId, editionHash);
    if (
      request !== this.generation ||
      profileId !== this.selectedProfileId() ||
      editionHash !== this.editionHash()
    )
      return;
    const pages = this.imagePages();
    const restoredIndex = position && position.pageIndex < pages.length ? position.pageIndex : 0;
    const pageChanged = restoredIndex !== this.imagePageIndex();
    if (pageChanged && this.ocrRunning()) this.reader.cancelOcr();
    if (pageChanged) this.generation += 1;
    this.imagePageIndex.set(restoredIndex);
    this.source.set(pages[restoredIndex].source);
    this.readingDirection.set(position?.direction ?? 'rtl');
    this.pageZoom.set((position?.zoomPercent ?? 100) / 100);
    if (pageChanged) {
      const generation = this.generation;
      this.text.set('');
      this.analysis.set(null);
      this.ocrRunning.set(true);
      this.busy.set(true);
      try {
        const result = await this.reader.recognizePng(pages[restoredIndex].bytes);
        if (generation !== this.generation) return;
        this.text.set(normalizeReadingText(result.text));
        this.ocrElapsedMs.set(result.elapsedMs);
      } catch (error) {
        if (generation === this.generation)
          this.error.set(error instanceof Error ? error.message : String(error));
      } finally {
        if (generation === this.generation) {
          this.ocrRunning.set(false);
          this.busy.set(false);
        }
      }
    }
    this.queueReadingPositionSave();
  }

  private queueReadingPositionSave(): void {
    const profileId = this.selectedProfileId();
    const editionHash = this.editionHash();
    if (!profileId || !editionHash || !this.imagePages().length) return;
    this.pendingPositionSave = {
      profileId,
      editionHash,
      pageIndex: this.imagePageIndex(),
      direction: this.readingDirection(),
      zoomPercent: Math.round(this.pageZoom() * 100),
      updatedAt: Math.floor(Date.now() / 1000),
    };
    if (this.positionSaveTimer) clearTimeout(this.positionSaveTimer);
    this.positionSaveTimer = setTimeout(() => this.flushReadingPositionSave(), 250);
  }

  private flushReadingPositionSave(): void {
    if (this.positionSaveTimer) clearTimeout(this.positionSaveTimer);
    this.positionSaveTimer = null;
    const pending = this.pendingPositionSave;
    this.pendingPositionSave = null;
    if (!pending) return;
    void this.reader.saveReadingPosition(pending).catch((error: unknown) => {
      this.captureMessage.set(
        `A posição de leitura não pôde ser salva: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  private pointerPosition(event: PointerEvent, stage: HTMLDivElement): [number, number] {
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return [0, 0];
    return [
      Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
      Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)),
    ];
  }

  private addImageRegion(selection: ReadingImageSelection): void {
    const region: ReadingImageRegion = { id: this.nextRegionId, selection };
    this.nextRegionId += 1;
    this.imageRegions.update((regions) => [...regions, region]);
    this.activeRegionId.set(region.id);
    this.imageSelection.set(selection);
    this.activeRegionBeforeDrag = null;
  }

  private releaseImagePages(): void {
    for (const page of this.imagePages()) URL.revokeObjectURL(page.objectUrl);
    this.imagePages.set([]);
    this.imagePageIndex.set(0);
  }
}
