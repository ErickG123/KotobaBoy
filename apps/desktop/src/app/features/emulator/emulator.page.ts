import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { GameSummary, RomIdentity } from '../../shared/models/game.model';
import type { EmulatorViewMode } from '../../shared/models/preferences.model';
import type {
  DictionaryWord,
  JapaneseTokenSummary,
  KanjiInfo,
  OcrCaptureMetadata,
  TranslationResult,
} from './models/japanese-analysis.model';
import { AppStateService } from '../../core/services/app-state.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import {
  DEFAULT_GAMEPAD_BUTTON_BINDINGS,
  DEFAULT_GAME_KEY_BINDINGS,
  GAME_KEY_ACTIONS,
  GAME_KEY_BITS,
  combineInputMasks,
  formatKeyCode,
  gameKeyActionLabel,
  mapGamepadToKeys,
  readGameKeyBindings,
  readGamepadButtonBindings,
  rebindGameKey,
  rebindGamepadButton,
  type GameKeyAction,
  type GamepadAction,
} from '../../core/utils/input-mapping';
import { createOcrCanvas } from '../../ocr-image.util';
import type { OcrPreprocessing } from '../../shared/models/ocr-image.model';
import { KbBadgeComponent } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import { EmulatorAudioService } from './services/emulator-audio.service';
import { JapaneseLearningPanelComponent } from './japanese-learning-panel.component';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

@Component({
  selector: 'app-emulator-page',
  providers: [EmulatorAudioService],
  imports: [
    KbIconComponent,
    KbBadgeComponent,
    KbEmptyStateComponent,
    JapaneseLearningPanelComponent,
  ],
  templateUrl: './emulator.page.html',
  styleUrl: './emulator.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmulatorPage implements AfterViewInit, OnDestroy, OnInit {
  @ViewChild('screen') private screen?: ElementRef<HTMLCanvasElement>;
  @ViewChild('workspaceSplit') private workspaceSplit?: ElementRef<HTMLElement>;

  protected readonly state = inject(AppStateService);
  protected readonly prefs = inject(PreferencesService);
  protected readonly tauri = inject(TauriBridgeService);
  private readonly audio = inject(EmulatorAudioService);
  private pauseIntentRevision = 0;

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly statusNotice = signal('');
  protected readonly keyBindings = signal(readGameKeyBindings());
  protected readonly keyActions = GAME_KEY_ACTIONS;
  protected readonly gamepadBindings = signal(readGamepadButtonBindings());
  protected readonly gamepadButtonIndices = Array.from({ length: 16 }, (_, index) => index);
  protected readonly pendingKeyAction = signal<GameKeyAction | null>(null);
  protected readonly showKeyBindings = signal(false);
  protected readonly fullscreen = signal(false);

  protected readonly ocrBusy = signal(false);
  protected readonly crop = signal<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  protected readonly ocrText = signal<string | null>(null);
  private readonly ocrRawText = signal('');
  private readonly ocrCapture = signal<OcrCaptureMetadata | null>(null);
  private readonly sourceCapturePng = signal<Blob | null>(null);
  protected readonly dialogSaving = signal(false);
  protected readonly ocrRevision = signal('');
  protected readonly tokens = signal<JapaneseTokenSummary[]>([]);
  protected readonly dictionaryResults = signal<DictionaryWord[]>([]);
  protected readonly kanjiInfo = signal<KanjiInfo | null>(null);
  protected readonly translationModels = signal<string[]>([]);
  protected readonly selectedTranslationModel = signal('');
  protected readonly translationOptIn = signal(false);
  protected readonly translationContextOptIn = signal(false);
  protected readonly translationBusy = signal(false);
  protected readonly translation = signal<TranslationResult | null>(null);
  protected readonly savedVocabulary = signal<Record<string, boolean>>({});

  protected readonly viewModes: Array<{ value: EmulatorViewMode; label: string }> = [
    { value: 'balanced', label: 'Equilibrado' },
    { value: 'immersion', label: 'Imersão' },
    { value: 'study', label: 'Estudo' },
    { value: 'focus', label: 'Foco' },
  ];

  protected readonly showLearningPanel = computed(() => this.prefs.emulatorViewMode() !== 'focus');

  protected readonly splitGridTemplate = computed(() => {
    const mode = this.prefs.emulatorViewMode();
    if (mode === 'focus') return 'minmax(0, 1fr)';
    if (mode === 'immersion') return 'minmax(0, 1fr) 340px';
    if (mode === 'study') return 'minmax(320px, 44%) 8px minmax(360px, 1fr)';
    const left = this.prefs.emulatorSplitPercent();
    return `minmax(320px, ${left}%) 8px minmax(320px, ${100 - left}%)`;
  });

  protected readonly nativeAspectRatio = computed(() => {
    const platform = this.state.activeRom()?.platform.toLowerCase();
    return platform === 'gb' || platform === 'gbc' ? '160 / 144' : '240 / 160';
  });

  private activeTranslationRequestId: string | null = null;
  private readonly currentDialogId = signal<number | null>(null);
  private dialogSaveInFlight: Promise<number> | null = null;
  private cropOrigin: { x: number; y: number } | null = null;
  private resizingSplit = false;
  private animationFrame = 0;
  private destroyed = false;
  private sramFlushTimer?: ReturnType<typeof setInterval>;
  private readonly heldKeys = new Set<string>();
  private lastSentKeys = -1;
  private keysSending = false;
  private keysDirty = false;
  private windowFocused = true;

  ngOnInit(): void {
    void this.state.refreshLibrary();
    void this.state.refreshLanguageRelease();
    if (this.tauri.isDesktop) {
      void this.activateAudio();
      void this.tauri
        .invoke<boolean>('ocr_status')
        .then((value) => this.state.ocrReady.set(value))
        .catch(() => this.state.ocrReady.set(false));
      this.sramFlushTimer = setInterval(() => {
        void this.tauri.invoke('flush_sram').catch((error) => this.error.set(String(error)));
      }, 5000);
    }
  }

  ngAfterViewInit(): void {
    const pump = async () => {
      if (this.state.activeRom() && this.screen && this.tauri.isDesktop) {
        void this.sendKeys();
        try {
          const buffer = await this.tauri.invoke<ArrayBuffer>('read_latest_frame');
          if (buffer.byteLength >= 28) {
            const view = new DataView(buffer);
            const width = view.getUint32(16, true);
            const height = view.getUint32(20, true);
            const stride = view.getUint32(24, true);
            if (
              width > 0 &&
              height > 0 &&
              stride === width * 4 &&
              buffer.byteLength === 28 + stride * height
            ) {
              const canvas = this.screen.nativeElement;
              if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
              }
              canvas
                .getContext('2d')
                ?.putImageData(
                  new ImageData(new Uint8ClampedArray(buffer, 28), width, height),
                  0,
                  0,
                );
            }
          }
        } catch (error) {
          this.error.set(error instanceof Error ? error.message : String(error));
        }
      }
      if (!this.destroyed) this.animationFrame = requestAnimationFrame(pump);
    };
    this.animationFrame = requestAnimationFrame(pump);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.cancelTranslation();
    cancelAnimationFrame(this.animationFrame);
    if (this.sramFlushTimer) clearInterval(this.sramFlushTimer);
    if (this.tauri.isDesktop) {
      void this.tauri.invoke('flush_sram').catch(() => undefined);
      void this.tauri.invoke('set_emulator_keys', { keys: 0 }).catch(() => undefined);
    }
  }

  protected beginSplitResize(event: PointerEvent): void {
    this.resizingSplit = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  protected moveSplitResize(event: PointerEvent): void {
    if (!this.resizingSplit || !this.workspaceSplit) return;
    const rect = this.workspaceSplit.nativeElement.getBoundingClientRect();
    if (!rect.width) return;
    const percent = ((event.clientX - rect.left) / rect.width) * 100;
    this.prefs.setEmulatorSplitPercent(percent);
  }

  protected endSplitResize(): void {
    this.resizingSplit = false;
  }

  protected onSplitKeyDown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.prefs.setEmulatorSplitPercent(this.prefs.emulatorSplitPercent() - 2);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.prefs.setEmulatorSplitPercent(this.prefs.emulatorSplitPercent() + 2);
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.prefs.resetEmulatorSplitPercent();
    }
  }

  protected beginCrop(event: PointerEvent): void {
    const point = this.cropPoint(event);
    if (!point) return;
    this.cropOrigin = point;
    this.crop.set({ left: point.x, top: point.y, width: 0, height: 0 });
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  protected moveCrop(event: PointerEvent): void {
    const point = this.cropPoint(event);
    if (point) this.updateCrop(point);
  }

  protected endCrop(event: PointerEvent): void {
    const point = this.cropPoint(event);
    if (point) this.updateCrop(point);
    this.cropOrigin = null;
    if ((this.crop()?.width ?? 0) < 1 || (this.crop()?.height ?? 0) < 1) this.crop.set(null);
  }

  protected cancelCrop(): void {
    this.cropOrigin = null;
  }

  private cropPoint(event: PointerEvent): { x: number; y: number } | null {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return rect.width && rect.height
      ? {
          x: Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)),
          y: Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100)),
        }
      : null;
  }

  private updateCrop(point: { x: number; y: number }): void {
    if (!this.cropOrigin) return;
    const left = Math.min(this.cropOrigin.x, point.x);
    const top = Math.min(this.cropOrigin.y, point.y);
    this.crop.set({
      left,
      top,
      width: Math.abs(point.x - this.cropOrigin.x),
      height: Math.abs(point.y - this.cropOrigin.y),
    });
  }

  protected setOcrText(event: Event): void {
    const text = (event.target as HTMLTextAreaElement).value;
    if (text === this.ocrText()) return;
    this.cancelTranslation();
    this.translationOptIn.set(false);
    this.translationContextOptIn.set(false);
    this.ocrText.set(text);
    this.translation.set(null);
    this.tokens.set([]);
    this.dictionaryResults.set([]);
    this.kanjiInfo.set(null);
  }

  protected async lookupKanji(surface: string): Promise<void> {
    const literal = [...surface].find((char) => /\p{Script=Han}/u.test(char));
    if (!literal) return;
    try {
      this.kanjiInfo.set(await this.tauri.invoke<KanjiInfo | null>('lookup_kanji', { literal }));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async lookupDictionary(term: string): Promise<void> {
    try {
      this.dictionaryResults.set(
        await this.tauri.invoke<DictionaryWord[]>('lookup_japanese_word', { term }),
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async analyzeJapanese(): Promise<void> {
    const text = this.ocrText();
    if (text === null) return;
    try {
      const result = await this.tauri.invoke<JapaneseTokenSummary[]>('analyze_japanese', { text });
      if (this.ocrText() === text) this.tokens.set(result);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected setTranslationOptIn(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    this.translationOptIn.set(enabled);
    if (!enabled) {
      this.translationContextOptIn.set(false);
      this.cancelTranslation();
    }
  }

  protected setTranslationContextOptIn(event: Event): void {
    this.translationContextOptIn.set((event.target as HTMLInputElement).checked);
  }

  protected selectTranslationModel(event: Event): void {
    this.selectedTranslationModel.set((event.target as HTMLSelectElement).value);
  }

  protected async loadTranslationModels(): Promise<void> {
    try {
      const models = await this.tauri.invoke<string[]>('local_ollama_models');
      this.translationModels.set(models);
      this.selectedTranslationModel.set(models[0] ?? '');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async translateLocally(): Promise<void> {
    const text = this.ocrText();
    if (
      !this.translationOptIn() ||
      !this.selectedTranslationModel() ||
      !text ||
      this.translationBusy()
    ) {
      return;
    }
    const requestId = crypto.randomUUID();
    this.activeTranslationRequestId = requestId;
    this.translationBusy.set(true);
    try {
      const result = await this.tauri.invoke<TranslationResult>('translate_locally', {
        text,
        model: this.selectedTranslationModel(),
        requestId,
        includeContext: this.translationContextOptIn(),
      });
      if (this.ocrText() === text) this.translation.set(result);
    } catch (error) {
      if (this.activeTranslationRequestId === requestId && this.ocrText() === text) {
        this.error.set(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (this.activeTranslationRequestId === requestId) {
        this.activeTranslationRequestId = null;
        this.translationBusy.set(false);
      }
    }
  }

  protected cancelTranslation(): void {
    const requestId = this.activeTranslationRequestId;
    if (requestId) {
      void this.tauri.invoke<boolean>('cancel_translation', { requestId }).catch(() => undefined);
    }
  }

  protected async saveDialog(): Promise<void> {
    if (this.ocrText() === null) return;
    try {
      await this.persistCurrentDialog();
      this.showNotice('Diálogo salvo no histórico local.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async persistCurrentDialog(): Promise<number> {
    if (this.dialogSaveInFlight) return this.dialogSaveInFlight;
    const operation = this.persistCurrentDialogOnce();
    this.dialogSaveInFlight = operation;
    this.dialogSaving.set(true);
    try {
      return await operation;
    } finally {
      if (this.dialogSaveInFlight === operation) this.dialogSaveInFlight = null;
      this.dialogSaving.set(false);
    }
  }

  private async persistCurrentDialogOnce(): Promise<number> {
    let id = this.currentDialogId();
    if (id === null) {
      const capture = this.ocrCapture();
      const sourceImage = this.sourceCapturePng();
      if (capture && sourceImage) {
        const cropSha256 = await this.tauri.invoke<string>(
          'store_capture_png',
          new Uint8Array(await sourceImage.arrayBuffer()),
          { headers: { 'content-type': 'image/png' } },
        );
        this.ocrCapture.set({ ...capture, cropSha256 });
      }
      id = await this.tauri.invoke<number>('save_dialog', {
        rawText: this.ocrRawText(),
        correctedText: this.ocrText(),
        ocrModel: this.ocrRevision(),
        capture: this.ocrCapture(),
      });
      this.currentDialogId.set(id);
      this.sourceCapturePng.set(null);
    } else {
      await this.tauri.invoke('correct_dialog', { id, correctedText: this.ocrText() });
    }
    if (this.translation()) {
      await this.tauri.invoke('save_translation', {
        dialogId: id,
        translation: this.translation(),
      });
    }
    return id;
  }

  protected async saveVocabularyToken(token: JapaneseTokenSummary): Promise<void> {
    const game = this.state.activeRom();
    if (!game || this.ocrText() === null || this.dialogSaving()) return;
    try {
      const sourceDialogId = await this.persistCurrentDialog();
      await this.tauri.invoke('save_vocabulary', {
        gameSha256: game.sha256,
        surface: token.surface,
        lemma: token.lemma || null,
        reading: token.reading || null,
        sourcePhrase: this.ocrText(),
        sourceDialogId,
      });
      this.savedVocabulary.update((items) => ({ ...items, [token.surface]: true }));
      await this.state.refreshVocabulary();
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async cancelOcr(): Promise<void> {
    try {
      await this.tauri.invoke('cancel_ocr');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected setOcrPreprocessing(event: Event): void {
    this.prefs.setOcrPreprocessing((event.target as HTMLSelectElement).value as OcrPreprocessing);
  }

  protected setPauseOnCapture(event: Event): void {
    this.prefs.setPauseOnCapture((event.target as HTMLInputElement).checked);
  }

  protected async recognizeCrop(): Promise<void> {
    const canvas = this.screen?.nativeElement;
    const selection = this.crop();
    if (!canvas || !selection || !this.state.ocrReady() || this.ocrBusy() || this.dialogSaving()) {
      return;
    }
    const sourceSession = this.state.activeRomSession();
    const sourceRomHash = this.state.activeRom()?.sha256;
    if (!sourceRomHash) return;
    const pauseRevisionAtCapture = this.pauseIntentRevision;
    const sx = Math.round((selection.left / 100) * canvas.width);
    const sy = Math.round((selection.top / 100) * canvas.height);
    const sw = Math.max(1, Math.round((selection.width / 100) * canvas.width));
    const sh = Math.max(1, Math.round((selection.height / 100) * canvas.height));
    let resumeAfterCapture = false;
    this.ocrBusy.set(true);
    this.error.set('');
    try {
      if (this.prefs.pauseOnCapture() && !this.state.emulatorPaused()) {
        await this.tauri.invoke('pause_emulator');
        this.state.emulatorPaused.set(true);
        resumeAfterCapture = true;
      }
      const original = createOcrCanvas(canvas, sx, sy, sw, sh, 'original');
      const originalBlob = await new Promise<Blob>((resolve, reject) =>
        original.toBlob(
          (value) =>
            value ? resolve(value) : reject(new Error('Falha ao codificar PNG original')),
          'image/png',
        ),
      );
      const cropped = createOcrCanvas(canvas, sx, sy, sw, sh, this.prefs.ocrPreprocessing());
      const blob = await new Promise<Blob>((resolve, reject) =>
        cropped.toBlob(
          (value) => (value ? resolve(value) : reject(new Error('Falha ao codificar PNG OCR'))),
          'image/png',
        ),
      );
      const result = await this.tauri.invoke<{
        text: string;
        modelRevision: string;
        elapsedMs: number;
      }>('recognize_crop', new Uint8Array(await blob.arrayBuffer()), {
        headers: { 'content-type': 'image/png' },
      });
      if (
        this.state.activeRomSession() !== sourceSession ||
        this.state.activeRom()?.sha256 !== sourceRomHash
      )
        return;
      this.ocrText.set(result.text);
      this.ocrRawText.set(result.text);
      this.ocrRevision.set(result.modelRevision);
      this.sourceCapturePng.set(originalBlob);
      this.ocrCapture.set({
        cropSha256: '',
        roiX: sx,
        roiY: sy,
        roiWidth: sw,
        roiHeight: sh,
        frameWidth: canvas.width,
        frameHeight: canvas.height,
        preprocessing: this.prefs.ocrPreprocessing(),
        ocrElapsedMs: result.elapsedMs,
      });
      this.currentDialogId.set(null);
      this.savedVocabulary.set({});
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      if (
        resumeAfterCapture &&
        this.state.activeRomSession() === sourceSession &&
        this.state.activeRom()?.sha256 === sourceRomHash &&
        this.pauseIntentRevision === pauseRevisionAtCapture &&
        this.state.emulatorPaused()
      ) {
        try {
          await this.tauri.invoke('resume_emulator');
          this.state.emulatorPaused.set(false);
          await this.activateAudio();
        } catch (error) {
          this.error.set(error instanceof Error ? error.message : String(error));
        }
      }
      this.ocrBusy.set(false);
    }
  }

  protected async launchGame(game: GameSummary): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.state.activeRom()) await this.tauri.invoke('flush_sram');
      const previousSha = this.state.activeRom()?.sha256;
      const rom = await this.tauri.invoke<RomIdentity>('launch_catalog_game', {
        sha256: game.sha256,
      });
      this.state.setActiveRom(rom);
      if (previousSha !== game.sha256) this.clearCaptureReview();
      this.state.emulatorPaused.set(false);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async pickRom(): Promise<void> {
    if (!this.tauri.isDesktop) return;
    this.error.set('');
    try {
      this.busy.set(true);
      if (this.state.activeRom()) {
        await this.tauri.invoke('flush_sram');
      }
      const identity = await this.tauri.invoke<RomIdentity | null>('select_and_load_rom');
      if (!identity) return;
      this.state.setActiveRom(identity);
      this.state.emulatorPaused.set(false);
      this.clearCaptureReview();
      await this.state.refreshLibrary();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  private clearCaptureReview(): void {
    this.currentDialogId.set(null);
    this.ocrText.set(null);
    this.ocrRawText.set('');
    this.ocrRevision.set('');
    this.ocrCapture.set(null);
    this.sourceCapturePng.set(null);
    this.tokens.set([]);
    this.dictionaryResults.set([]);
    this.kanjiInfo.set(null);
    this.translation.set(null);
    this.savedVocabulary.set({});
  }

  @HostListener('window:keydown', ['$event'])
  protected onKeyDown(event: KeyboardEvent): void {
    if (this.pendingKeyAction()) {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') this.pendingKeyAction.set(null);
      else if (!event.repeat) this.finishKeyRebind(event.code);
      return;
    }
    if (isEditableElement(event.target)) return;
    void this.activateAudio();
    const bit = this.keyBit(event.code);
    if (bit === undefined || !this.state.activeRom()) return;
    event.preventDefault();
    if (this.heldKeys.has(event.code)) return;
    this.heldKeys.add(event.code);
    void this.sendKeys();
  }

  @HostListener('window:keyup', ['$event'])
  protected onKeyUp(event: KeyboardEvent): void {
    if (!this.heldKeys.delete(event.code)) return;
    if (!isEditableElement(event.target)) event.preventDefault();
    void this.sendKeys();
  }

  @HostListener('window:blur')
  protected onWindowBlur(): void {
    this.windowFocused = false;
    this.heldKeys.clear();
    void this.sendKeys();
  }

  @HostListener('window:focus')
  protected onWindowFocus(): void {
    this.windowFocused = true;
    void this.sendKeys();
  }

  @HostListener('document:fullscreenchange')
  protected onFullscreenChange(): void {
    const canvas = this.screen?.nativeElement;
    const active = document.fullscreenElement === canvas?.parentElement;
    this.fullscreen.set(active);
    if (canvas) {
      if (active) {
        const integerScale = Math.max(
          1,
          Math.floor(Math.min(innerWidth / canvas.width, innerHeight / canvas.height)),
        );
        canvas.style.width = `${canvas.width * integerScale}px`;
        canvas.style.height = `${canvas.height * integerScale}px`;
      } else {
        canvas.style.removeProperty('width');
        canvas.style.removeProperty('height');
      }
    }
  }

  @HostListener('window:pointerdown')
  protected onPointerAudioGesture(): void {
    void this.activateAudio();
  }

  private async activateAudio(): Promise<void> {
    const error = await this.audio.activate(this.prefs.audioVolume(), this.prefs.audioMuted());
    if (error) this.error.set(error);
  }

  private keyBit(code: string): number | undefined {
    const action = (Object.keys(this.keyBindings()) as GameKeyAction[]).find(
      (key) => this.keyBindings()[key] === code,
    );
    if (
      !action ||
      ((action === 'l' || action === 'r') &&
        this.state.activeRom()?.platform.toLowerCase() !== 'gba')
    ) {
      return undefined;
    }
    return GAME_KEY_BITS[action];
  }

  protected beginKeyRebind(action: GameKeyAction): void {
    this.pendingKeyAction.set(action);
  }

  protected keyName = formatKeyCode;
  protected keyActionLabel = gameKeyActionLabel;

  protected resetKeyBindings(): void {
    this.keyBindings.set({ ...DEFAULT_GAME_KEY_BINDINGS });
    this.pendingKeyAction.set(null);
    try {
      localStorage.removeItem('kotobaboy.game-key-bindings.v1');
    } catch (error) {
      this.error.set(`Não foi possível redefinir as teclas: ${String(error)}`);
    }
    void this.sendKeys();
  }

  protected setGamepadBinding(action: GamepadAction, event: Event): void {
    const button = Number((event.target as HTMLSelectElement).value);
    if (!Number.isInteger(button) || button < 0 || button >= 32) return;
    const bindings = rebindGamepadButton(this.gamepadBindings(), action, button);
    this.gamepadBindings.set(bindings);
    try {
      localStorage.setItem('kotobaboy.gamepad-button-bindings.v1', JSON.stringify(bindings));
    } catch (error) {
      this.error.set(`Não foi possível salvar os botões: ${String(error)}`);
    }
    void this.sendKeys();
  }

  protected resetGamepadBindings(): void {
    this.gamepadBindings.set({ ...DEFAULT_GAMEPAD_BUTTON_BINDINGS });
    try {
      localStorage.removeItem('kotobaboy.gamepad-button-bindings.v1');
    } catch (error) {
      this.error.set(`Não foi possível redefinir os botões: ${String(error)}`);
    }
    void this.sendKeys();
  }

  private finishKeyRebind(code: string): void {
    const action = this.pendingKeyAction();
    if (
      !action ||
      !code ||
      code.startsWith('Control') ||
      code.startsWith('Alt') ||
      code.startsWith('Shift') ||
      code.startsWith('Meta')
    ) {
      return;
    }
    const bindings = rebindGameKey(this.keyBindings(), action, code);
    this.keyBindings.set(bindings);
    this.pendingKeyAction.set(null);
    try {
      localStorage.setItem('kotobaboy.game-key-bindings.v1', JSON.stringify(bindings));
    } catch (error) {
      this.error.set(`Não foi possível salvar as teclas: ${String(error)}`);
    }
    void this.sendKeys();
  }

  private async sendKeys(): Promise<void> {
    const rom = this.state.activeRom();
    if (!this.tauri.isDesktop || !rom) return;
    if (this.keysSending) {
      this.keysDirty = true;
      return;
    }
    this.keysSending = true;
    try {
      do {
        this.keysDirty = false;
        let keyboardKeys = 0;
        let gamepadKeys = 0;
        for (const code of this.heldKeys) keyboardKeys |= this.keyBit(code) ?? 0;
        if (this.windowFocused) {
          const gamepad = Array.from(navigator.getGamepads()).find(
            (pad): pad is Gamepad => pad !== null && pad.connected,
          );
          if (gamepad)
            gamepadKeys = mapGamepadToKeys(gamepad, rom.platform, this.gamepadBindings());
        }
        const keys = combineInputMasks(keyboardKeys, gamepadKeys, this.windowFocused);
        if (keys !== this.lastSentKeys) {
          await this.tauri.invoke('set_emulator_keys', { keys });
          this.lastSentKeys = keys;
        }
      } while (this.keysDirty);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.keysSending = false;
      if (this.keysDirty) void this.sendKeys();
    }
  }

  protected setAudioVolume(event: Event): void {
    this.prefs.setAudioVolume(Number((event.target as HTMLInputElement).value));
    void this.applyAudioGain();
  }

  protected toggleAudioMute(): void {
    this.prefs.setAudioMuted(!this.prefs.audioMuted());
    void this.applyAudioGain();
  }

  private async applyAudioGain(): Promise<void> {
    try {
      await this.audio.setGain(this.prefs.audioVolume(), this.prefs.audioMuted());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async togglePause(): Promise<void> {
    const paused = this.state.emulatorPaused();
    const command = paused ? 'resume_emulator' : 'pause_emulator';
    try {
      await this.tauri.invoke(command);
      this.state.emulatorPaused.set(!paused);
      this.pauseIntentRevision += 1;
      if (paused) {
        await this.activateAudio();
      }
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async toggleFullscreen(): Promise<void> {
    const stage = this.screen?.nativeElement.parentElement;
    if (!stage) return;
    try {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch (error) {
      this.error.set(`Tela cheia indisponível: ${String(error)}`);
    }
  }

  protected async saveState(): Promise<void> {
    try {
      await this.tauri.invoke('save_state');
      this.showNotice('Save state gravado no slot local.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async loadState(): Promise<void> {
    try {
      await this.tauri.invoke('load_state');
      this.state.invalidateActiveRomSession();
      this.showNotice('Save state carregado.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async resetGame(): Promise<void> {
    if (
      !window.confirm(
        'Reiniciar o jogo atual? Progresso não salvo em SRAM ou save state será perdido.',
      )
    ) {
      return;
    }
    try {
      await this.tauri.invoke('reset_emulator');
      this.state.invalidateActiveRomSession();
      this.showNotice('Emulador reiniciado.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private showNotice(message: string): void {
    this.statusNotice.set(message);
    setTimeout(() => {
      if (this.statusNotice() === message) this.statusNotice.set('');
    }, 2600);
  }
}
