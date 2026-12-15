import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { OcrPreprocessing } from '../../shared/models/ocr-image.model';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import { AppStateService } from '../../core/services/app-state.service';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import type { GameProfile } from '../game-profiles/public-api';
import { GameProfileStorageService } from '../game-profiles/public-api';
import type {
  OcrLabImageSize,
  OcrLabPoint,
  OcrLabRegion,
  OcrLabResult,
  OcrLabRunExport,
  OcrLabSelection,
} from './models/ocr-lab.model';
import {
  characterErrorRate,
  mapGameProfileRegionsToImage,
  rectangleFromPoints,
  regionFromSelection,
} from './utils/ocr-lab.util';
import { createOcrCanvas, ocrImageOptions } from '../ocr-processing/public-api';
import type { FontGlyphMatch, FontGlyphSample, GlyphReviewState } from './models/font-studio.model';
import {
  computeGlyphFingerprint,
  createFontGlyphSample,
  exportVersionedCharTable,
  matchGlyphWithAbstention,
  summarizeFontAtlas,
} from './utils/font-studio.util';

const PREPROCESSING_OPTIONS: ReadonlyArray<{ value: OcrPreprocessing; label: string }> = [
  { value: 'original', label: 'Original' },
  { value: 'nearest-2x', label: 'Nearest 2×' },
  { value: 'nearest-4x', label: 'Nearest 4×' },
  { value: 'nearest-6x', label: 'Nearest 6×' },
  { value: 'gray-contrast-4x', label: 'Contraste cinza 4×' },
  { value: 'threshold-4x', label: 'Limiar preto e branco 4×' },
];

@Component({
  selector: 'app-ocr-lab-page',
  imports: [KbIconComponent],
  templateUrl: './ocr-lab.page.html',
  styleUrl: './ocr-lab.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OcrLabPage implements OnDestroy, OnInit {
  @ViewChild('sourceCanvas') private sourceCanvas?: ElementRef<HTMLCanvasElement>;

  protected readonly tauri = inject(TauriBridgeService);
  protected readonly state = inject(AppStateService);
  private readonly gameProfileStorage = inject(GameProfileStorageService);
  protected readonly preprocessingOptions = PREPROCESSING_OPTIONS;
  protected readonly imageName = signal('');
  protected readonly imageSize = signal<OcrLabImageSize | null>(null);
  protected readonly regions = signal<OcrLabRegion[]>([]);
  protected readonly gameProfiles = signal<GameProfile[]>([]);
  protected readonly selectedGameProfileId = signal('');
  protected readonly selectedRegionId = signal<string | null>(null);
  protected readonly results = signal<OcrLabResult[]>([]);
  protected readonly preprocessing = signal<OcrPreprocessing>('original');
  protected readonly processedPreviewUrl = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly ocrReady = signal(false);
  protected readonly error = signal('');
  protected readonly draftSelection = signal<OcrLabSelection | null>(null);
  protected readonly glyphAtlas = signal<FontGlyphSample[]>([]);
  protected readonly glyphCharacterInput = signal('');
  protected readonly glyphMatchResult = signal<FontGlyphMatch | null>(null);
  protected readonly fontAtlasSummary = computed(() => summarizeFontAtlas(this.glyphAtlas()));
  protected readonly selectedGameProfile = computed(
    () =>
      this.gameProfiles().find((profile) => profile.id === this.selectedGameProfileId()) ?? null,
  );
  protected readonly canApplyGameProfile = computed(() => {
    const rom = this.state.activeRom();
    const size = this.imageSize();
    const profile = this.selectedGameProfile();
    const platform = supportedPlatform(rom?.platform);
    return Boolean(
      rom &&
      size &&
      profile &&
      platform &&
      profile.regions.length > 0 &&
      mapGameProfileRegionsToImage(profile, size, rom.sha256, platform),
    );
  });
  private selectionStart: OcrLabPoint | null = null;
  private runGeneration = 0;
  private previewGeneration = 0;

  ngOnInit(): void {
    this.refreshGameProfiles();
    void this.tauri
      .invoke<boolean>('ocr_status')
      .then((ready) => this.ocrReady.set(ready))
      .catch(() => this.ocrReady.set(false));
  }

  ngOnDestroy(): void {
    this.runGeneration += 1;
    this.previewGeneration += 1;
    if (this.busy()) void this.tauri.invoke('cancel_ocr').catch(() => undefined);
    this.revokePreview();
  }

  protected async importImage(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) {
      this.error.set('Escolha uma imagem local de até 20 MiB.');
      return;
    }
    if (this.busy()) await this.cancelOcr();
    const canvas = this.sourceCanvas?.nativeElement;
    if (!canvas) return;
    try {
      const bitmap = await createImageBitmap(file);
      try {
        if (
          bitmap.width > 8192 ||
          bitmap.height > 8192 ||
          bitmap.width * bitmap.height > 16_777_216
        ) {
          throw new Error('A imagem deve ter no máximo 8192 pixels por lado e 16 megapixels.');
        }
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Não foi possível abrir a superfície da imagem.');
        context.drawImage(bitmap, 0, 0);
      } finally {
        bitmap.close();
      }
      this.imageName.set(file.name);
      this.imageSize.set({ width: canvas.width, height: canvas.height });
      this.regions.set([]);
      this.selectedRegionId.set(null);
      this.results.set([]);
      this.error.set('');
      this.updatePreview(null);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected setPreprocessing(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const option = PREPROCESSING_OPTIONS.find((candidate) => candidate.value === value);
    if (!option) return;
    this.preprocessing.set(option.value);
    const region = this.selectedRegion();
    if (region) {
      const updated = { ...region, preprocessing: option.value };
      this.regions.update((items) => items.map((item) => (item.id === region.id ? updated : item)));
      this.updatePreview(updated);
    } else {
      this.updatePreview(null);
    }
  }

  protected beginRegionSelection(event: PointerEvent): void {
    if (event.button !== 0) return;
    const point = this.normalizedPoint(event);
    if (!point) return;
    this.selectionStart = point;
    this.draftSelection.set({ left: point.x, top: point.y, width: 0, height: 0 });
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  protected updateRegionSelection(event: PointerEvent): void {
    if (!this.selectionStart) return;
    const point = this.normalizedPoint(event);
    if (!point) return;
    this.draftSelection.set(rectangleFromPoints(this.selectionStart, point));
  }

  protected finishRegionSelection(event: PointerEvent): void {
    const point = this.normalizedPoint(event);
    const start = this.selectionStart;
    this.selectionStart = null;
    if (!point || !start) return;
    const selection = rectangleFromPoints(start, point);
    if (selection.width < 0.01 || selection.height < 0.01) {
      this.draftSelection.set(null);
      return;
    }
    if (this.regions().length >= 32) {
      this.error.set('O laboratório aceita até 32 regiões por imagem.');
      this.draftSelection.set(null);
      return;
    }
    const size = this.imageSize();
    if (!size) return;
    const region = regionFromSelection(
      selection,
      size,
      crypto.randomUUID(),
      this.regions().length + 1,
    );
    if (!region) {
      this.error.set('A região selecionada ficou fora dos limites da imagem.');
      return;
    }
    const namedRegion = {
      ...region,
      name: `Região ${region.order}`,
      preprocessing: this.preprocessing(),
    };
    this.regions.update((items) => [...items, namedRegion]);
    this.selectedRegionId.set(namedRegion.id);
    this.draftSelection.set(null);
    this.updatePreview(namedRegion);
  }

  protected selectRegion(region: OcrLabRegion): void {
    this.selectedRegionId.set(region.id);
    this.preprocessing.set(region.preprocessing ?? 'original');
    this.updatePreview(region);
  }

  protected refreshGameProfiles(): void {
    const rom = this.state.activeRom();
    const platform = supportedPlatform(rom?.platform);
    this.gameProfiles.set(rom && platform ? this.gameProfileStorage.list(rom.sha256) : []);
    this.selectedGameProfileId.set('');
  }

  protected setGameProfile(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    this.selectedGameProfileId.set(target.value);
  }

  protected gameProfileMessage(): string {
    const rom = this.state.activeRom();
    const size = this.imageSize();
    const profile = this.selectedGameProfile();
    if (!rom) return 'Carregue uma ROM para consultar os perfis locais vinculados ao seu hash.';
    if (this.gameProfiles().length === 0) return 'Nenhum perfil OCR local para o hash desta ROM.';
    if (!profile) return 'Escolha um perfil; regiões não são aplicadas automaticamente.';
    if (!size) return 'Importe uma imagem antes de aplicar as regiões.';
    const platform = supportedPlatform(rom.platform);
    if (
      !platform ||
      profile.platform !== platform ||
      profile.gameSha256.toLowerCase() !== rom.sha256.toLowerCase()
    ) {
      return 'Este perfil não corresponde ao console e ao hash da ROM ativa.';
    }
    if (!mapGameProfileRegionsToImage(profile, size, rom.sha256, platform)) {
      return 'A proporção da imagem não corresponde à resolução nativa deste console.';
    }
    if (profile.regions.length === 0) return 'Este perfil ainda não contém regiões.';
    return `Compatível com ROM exata · ${profile.regions.length} regiões serão carregadas.`;
  }

  protected applyGameProfile(): void {
    const rom = this.state.activeRom();
    const size = this.imageSize();
    const profile = this.selectedGameProfile();
    const platform = supportedPlatform(rom?.platform);
    if (!rom || !size || !profile || !platform) return;
    const regions = mapGameProfileRegionsToImage(profile, size, rom.sha256, platform);
    if (!regions?.length) {
      this.error.set('Perfil incompatível com a ROM ou proporção desta imagem.');
      return;
    }
    this.regions.set(regions);
    this.results.set([]);
    this.selectedRegionId.set(regions[0].id);
    this.preprocessing.set(regions[0].preprocessing ?? 'original');
    this.error.set('');
    this.updatePreview(regions[0]);
  }

  protected removeRegion(regionId: string): void {
    const next = this.regions().filter((region) => region.id !== regionId);
    this.regions.set(next.map((region, index) => ({ ...region, order: index + 1 })));
    this.results.update((items) => items.filter((result) => result.regionId !== regionId));
    if (this.selectedRegionId() === regionId) {
      const nextSelected = next[0] ?? null;
      this.selectedRegionId.set(nextSelected?.id ?? null);
      this.updatePreview(nextSelected);
    }
  }

  protected async runOcr(): Promise<void> {
    const canvas = this.sourceCanvas?.nativeElement;
    const regions = this.regions();
    if (!canvas || regions.length === 0 || !this.tauri.isDesktop || !this.ocrReady()) return;
    const generation = ++this.runGeneration;
    const preprocessing = this.preprocessing();
    this.busy.set(true);
    this.error.set('');
    this.results.set([]);
    for (const region of regions) {
      if (generation !== this.runGeneration) break;
      try {
        const regionPreprocessing = region.preprocessing ?? preprocessing;
        const scale = ocrImageOptions(regionPreprocessing).scale;
        if (region.width * region.height * scale * scale > 12_000_000) {
          throw new Error('Reduza a região ou a ampliação para limitar o uso de memória.');
        }
        const processed = createOcrCanvas(
          canvas,
          region.x,
          region.y,
          region.width,
          region.height,
          regionPreprocessing,
        );
        const blob = await canvasToPng(processed);
        const response = await this.tauri.invoke<{
          text: string;
          elapsedMs: number;
        }>('recognize_crop', new Uint8Array(await blob.arrayBuffer()), {
          headers: { 'content-type': 'image/png' },
        });
        if (generation !== this.runGeneration) break;
        this.results.update((items) => [
          ...items,
          {
            regionId: region.id,
            rawText: response.text,
            correctedText: response.text,
            groundTruthText: '',
            preprocessing: regionPreprocessing,
            elapsedMs: response.elapsedMs,
            error: null,
          },
        ]);
      } catch (error) {
        if (generation !== this.runGeneration) break;
        this.results.update((items) => [
          ...items,
          {
            regionId: region.id,
            rawText: '',
            correctedText: '',
            groundTruthText: '',
            preprocessing: region.preprocessing ?? preprocessing,
            elapsedMs: null,
            error: error instanceof Error ? error.message : String(error),
          },
        ]);
      }
    }
    if (generation === this.runGeneration) this.busy.set(false);
  }

  protected async cancelOcr(): Promise<void> {
    this.runGeneration += 1;
    this.busy.set(false);
    await this.tauri.invoke('cancel_ocr').catch(() => undefined);
  }

  protected correctResult(regionId: string, event: Event): void {
    const text = (event.target as HTMLTextAreaElement).value;
    this.results.update((items) =>
      items.map((item) => (item.regionId === regionId ? { ...item, correctedText: text } : item)),
    );
  }

  protected setGroundTruth(regionId: string, event: Event): void {
    const text = (event.target as HTMLTextAreaElement).value;
    this.results.update((items) =>
      items.map((item) => (item.regionId === regionId ? { ...item, groundTruthText: text } : item)),
    );
  }

  protected cerPercent(reference: string, hypothesis: string): string {
    const rate = characterErrorRate(reference, hypothesis);
    if (rate === null) return 'indisponível';
    return `${(rate * 100).toFixed(2)}%`;
  }

  protected exportRunJson(): void {
    const size = this.imageSize();
    const exportData: OcrLabRunExport = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      engine: 'local-manga-ocr',
      comparison:
        'exact Unicode code points; no normalization; dakuten, punctuation and variants preserved',
      imageSize: size,
      preprocessing: this.preprocessing(),
      results: this.results().flatMap((result) => {
        const region = this.regions().find((item) => item.id === result.regionId);
        if (!region) return [];
        return [
          {
            order: region.order,
            region: {
              x: region.x,
              y: region.y,
              width: region.width,
              height: region.height,
              name: region.name,
            },
            preprocessing: result.preprocessing,
            rawText: result.rawText,
            correctedText: result.correctedText,
            groundTruthText: result.groundTruthText,
            rawCharacterErrorRate: result.groundTruthText
              ? characterErrorRate(result.groundTruthText, result.rawText)
              : null,
            correctedCharacterErrorRate: result.groundTruthText
              ? characterErrorRate(result.groundTruthText, result.correctedText)
              : null,
            elapsedMs: result.elapsedMs,
            error: result.error,
          },
        ];
      }),
    };
    const payload = new TextEncoder().encode(JSON.stringify(exportData, null, 2));
    if (payload.byteLength > 2 * 1024 * 1024) {
      this.error.set('O relatório excede o limite local de 2 MiB. Reduza o texto corrigido.');
      return;
    }
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'kotobaboy-ocr-lab-run.json';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  protected regionNumber(regionId: string): number {
    return this.regions().find((region) => region.id === regionId)?.order ?? 0;
  }

  protected regionLabel(regionId: string): string {
    const region = this.regions().find((item) => item.id === regionId);
    return region?.name ?? `Região ${region?.order ?? 0}`;
  }

  protected regionBox(region: OcrLabRegion): OcrLabSelection {
    const size = this.imageSize();
    if (!size) return { left: 0, top: 0, width: 0, height: 0 };
    return {
      left: (region.x / size.width) * 100,
      top: (region.y / size.height) * 100,
      width: (region.width / size.width) * 100,
      height: (region.height / size.height) * 100,
    };
  }

  protected draftBox(): OcrLabSelection | null {
    const draft = this.draftSelection();
    if (!draft) return null;
    return {
      left: draft.left * 100,
      top: draft.top * 100,
      width: draft.width * 100,
      height: draft.height * 100,
    };
  }

  private selectedRegion(): OcrLabRegion | null {
    return this.regions().find((region) => region.id === this.selectedRegionId()) ?? null;
  }

  private updatePreview(region: OcrLabRegion | null): void {
    const generation = ++this.previewGeneration;
    const canvas = this.sourceCanvas?.nativeElement;
    if (!canvas || !region) {
      this.revokePreview();
      return;
    }
    try {
      const processed = createOcrCanvas(
        canvas,
        region.x,
        region.y,
        region.width,
        region.height,
        region.preprocessing ?? this.preprocessing(),
      );
      void canvasToPng(processed).then((blob) => {
        if (generation !== this.previewGeneration) return;
        this.revokePreview();
        this.processedPreviewUrl.set(URL.createObjectURL(blob));
      });
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private revokePreview(): void {
    this.previewGeneration += 1;
    const url = this.processedPreviewUrl();
    if (url) URL.revokeObjectURL(url);
    this.processedPreviewUrl.set(null);
  }

  protected setGlyphCharacterInput(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) {
      this.glyphCharacterInput.set(input.value);
    }
  }

  protected registerSelectedGlyph(reviewState: GlyphReviewState = 'unreviewed'): void {
    const region = this.regions().find((item) => item.id === this.selectedRegionId());
    const canvas = this.sourceCanvas?.nativeElement;
    const char = this.glyphCharacterInput().trim();
    if (!canvas || !region || !char) {
      this.error.set('Selecione uma região e informe o caractere exato para cadastrar o glifo.');
      return;
    }
    const pixels = this.extractGrayscalePixels(canvas, region);
    if (!pixels) return;
    const fingerprintHex = computeGlyphFingerprint(pixels, region.width, region.height);
    const sample = createFontGlyphSample({
      id: `glyph-${Date.now()}-${this.glyphAtlas().length + 1}`,
      romSha256: this.state.activeRom()?.sha256 ?? 'local-image',
      gameProfileId: this.selectedGameProfileId() || null,
      character: char,
      bitmapWidth: region.width,
      bitmapHeight: region.height,
      fingerprintHex,
      reviewState,
    });
    this.glyphAtlas.update((items) => [sample, ...items]);
    this.glyphCharacterInput.set('');
    this.error.set('');
  }

  protected testSelectedGlyphMatch(): void {
    const region = this.regions().find((item) => item.id === this.selectedRegionId());
    const canvas = this.sourceCanvas?.nativeElement;
    if (!canvas || !region) {
      this.error.set('Selecione uma região para testar correspondência de glifo.');
      return;
    }
    const pixels = this.extractGrayscalePixels(canvas, region);
    if (!pixels) return;
    const fingerprintHex = computeGlyphFingerprint(pixels, region.width, region.height);
    this.glyphMatchResult.set(matchGlyphWithAbstention(fingerprintHex, this.glyphAtlas()));
    this.error.set('');
  }

  protected setGlyphReviewState(sampleId: string, reviewState: GlyphReviewState): void {
    this.glyphAtlas.update((items) =>
      items.map((item) => (item.id === sampleId ? { ...item, reviewState } : item)),
    );
  }

  protected exportFontCharTableJson(): void {
    const entries: Record<string, string> = {};
    for (const sample of this.glyphAtlas()) {
      if (sample.reviewState !== 'rejected') {
        entries[sample.fingerprintHex] = sample.character;
      }
    }
    const json = exportVersionedCharTable(
      this.state.activeRom()?.sha256 ?? 'local-image',
      'v1.0',
      entries,
    );
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'kotobaboy-font-char-table.json';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private extractGrayscalePixels(
    canvas: HTMLCanvasElement,
    region: OcrLabRegion,
  ): Uint8Array | null {
    const context = canvas.getContext('2d');
    if (!context || region.width <= 0 || region.height <= 0) return null;
    const data = context.getImageData(region.x, region.y, region.width, region.height).data;
    const pixels = new Uint8Array(region.width * region.height);
    for (let i = 0; i < pixels.length; i += 1) {
      const offset = i * 4;
      pixels[i] = Math.round(
        0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2],
      );
    }
    return pixels;
  }

  private normalizedPoint(event: PointerEvent): OcrLabPoint | null {
    const canvas = this.sourceCanvas?.nativeElement;
    if (!canvas || !this.imageSize()) return null;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    return {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    };
  }
}

function supportedPlatform(value: string | undefined): 'gb' | 'gbc' | 'gba' | null {
  const platform = value?.toLowerCase();
  return platform === 'gb' || platform === 'gbc' || platform === 'gba' ? platform : null;
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Não foi possível criar PNG.'))),
      'image/png',
    );
  });
}
