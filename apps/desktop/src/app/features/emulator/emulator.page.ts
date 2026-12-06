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
  effect,
  inject,
  signal,
} from '@angular/core';
import type { GameSummary, RomIdentity } from '../../shared/models/game.model';
import type {
  EmulatorSpeedMode,
  EmulatorViewMode,
  EmulatorVisualFilter,
} from '../../shared/models/preferences.model';
import type {
  DictionaryWord,
  JapaneseTokenSummary,
  KanjiInfo,
  OcrCaptureMetadata,
  TranslationResult,
} from './models/japanese-analysis.model';
import type { EmulatorInputProfile } from './models/input-profile.model';
import type { ScreenshotViewModel, StoredScreenshot } from './models/screenshot-metadata.model';
import type { SaveSlot, SaveSlotViewModel } from './models/save-slot.model';
import type {
  EmulatorCheatEntry,
  EmulatorCheatFormat,
  EmulatorCheatPackage,
} from './models/cheat-entry.model';
import type { DialogueDetectionProfile } from './models/dialogue-detection.model';
import type {
  OverlayMode,
  OverlayContrast,
  OverlayPayload,
  OverlayPosition,
  OverlayPreferences,
  OverlayTextSegment,
} from './models/overlay.model';
import { DialogueDetectionService } from './services/dialogue-detection.service';
import { EmulatorRecordingService } from './services/emulator-recording.service';
import { EmulatorCheatProfileService } from './services/emulator-cheat-profile.service';
import { AppStateService } from '../../core/services/app-state.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import type { SecondaryWindowState } from '../companion/public-api';
import {
  DEFAULT_GAMEPAD_BUTTON_BINDINGS,
  DEFAULT_GAMEPAD_AXIS_BINDINGS,
  DEFAULT_GAME_KEY_BINDINGS,
  GAME_KEY_ACTIONS,
  GAME_KEY_BITS,
  GAMEPAD_DIRECTION_ACTIONS,
  calibrateGamepadAxes,
  combineInputMasks,
  formatKeyCode,
  gameKeyActionLabel,
  mapGamepadToKeys,
  formatGamepadAxis,
  readGameKeyBindings,
  readGamepadButtonBindings,
  rebindGameKey,
  rebindGamepadButton,
  rebindGamepadAxis,
  type GamepadAxisBinding,
  type GamepadAxisBindings,
  type GamepadDirectionAction,
  type GameKeyAction,
  type GamepadAction,
} from '../../core/utils/input-mapping';
import { createOcrCanvas } from '../ocr-processing/public-api';
import type { OcrPreprocessing } from '../../shared/models/ocr-image.model';
import { KbBadgeComponent } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import { EmulatorAudioService } from './services/emulator-audio.service';
import { EmulatorInputProfileService } from './services/input-profile.service';
import { ScreenshotGalleryService } from './services/screenshot-gallery.service';
import {
  DEFAULT_OVERLAY_PREFERENCES,
  OverlayPreferencesService,
} from './services/overlay-preferences.service';
import { JapaneseTtsService } from './services/japanese-tts.service';
import { gameVolumeForSpeech } from './utils/japanese-audio.util';
import { isOverlayPayloadCurrent } from './utils/overlay-payload.util';
import { parseFramePacketMetadata } from './utils/frame-packet.util';
import { compositeCanvasWithOverlay } from './utils/overlay-screenshot.adapter';
import { clampOverlayPosition } from './utils/overlay-position.util';
import { segmentOverlaySource } from './utils/overlay-text-segments.util';
import { isValidSaveSlotName } from './utils/save-slot-name.util';
import { JapaneseLearningPanelComponent } from './japanese-learning-panel.component';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function isEmulatorSpeedMode(value: string): value is EmulatorSpeedMode {
  return value === 'half' || value === 'normal' || value === 'double' || value === 'quadruple';
}

function isEmulatorVisualFilter(value: string): value is EmulatorVisualFilter {
  return (
    value === 'original' ||
    value === 'smooth' ||
    value === 'lcd' ||
    value === 'crt' ||
    value === 'dmg'
  );
}

const CHEAT_FORMAT_OPTIONS: ReadonlyArray<{ value: EmulatorCheatFormat; label: string }> = [
  { value: 'game_boy_auto', label: 'GB/GBC · detectar automaticamente' },
  { value: 'game_boy_game_shark', label: 'GB/GBC · GameShark' },
  { value: 'game_boy_game_genie', label: 'GB/GBC · Game Genie' },
  { value: 'game_boy_vba', label: 'GB/GBC · VBA' },
  { value: 'game_advance_auto', label: 'GBA · detectar automaticamente' },
  { value: 'game_advance_code_breaker', label: 'GBA · CodeBreaker' },
  { value: 'game_advance_game_shark', label: 'GBA · GameShark' },
  { value: 'game_advance_action_replay', label: 'GBA · Action Replay' },
  { value: 'game_advance_vba', label: 'GBA · VBA' },
];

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
  @ViewChild('screenStage') private screenStage?: ElementRef<HTMLDivElement>;
  @ViewChild('translationOverlay') private translationOverlay?: ElementRef<HTMLDivElement>;
  @ViewChild('workspaceSplit') private workspaceSplit?: ElementRef<HTMLElement>;
  @ViewChild('saveSlotNameInput')
  private set saveSlotNameInput(element: ElementRef<HTMLInputElement> | undefined) {
    element?.nativeElement.focus();
    element?.nativeElement.select();
  }

  protected readonly state = inject(AppStateService);
  protected readonly prefs = inject(PreferencesService);
  protected readonly tauri = inject(TauriBridgeService);
  protected readonly companionWindowEnabled = signal(false);
  private readonly companionSessionId = crypto.randomUUID();
  private readonly companionCaptureId = signal(crypto.randomUUID());
  private readonly companionTextSession = signal(-1);
  private companionRevision = Date.now() * 1_000;
  private readonly companionStateEffect = effect(() => {
    if (!this.companionWindowEnabled() || !this.tauri.isDesktop) return;
    const rom = this.state.activeRom();
    const rawText =
      this.companionTextSession() === this.state.activeRomSession() ? this.ocrText() : null;
    const payload: SecondaryWindowState = {
      schemaVersion: 1,
      sessionId: `${this.companionSessionId}:${this.state.activeRomSession()}`,
      captureId: this.companionCaptureId(),
      revision: ++this.companionRevision,
      romSha256: rom?.sha256 ?? null,
      text: rawText === null ? null : [...rawText].slice(0, 20_000).join(''),
      updatedAt: Date.now(),
    };
    void this.tauri.invoke('publish_companion_state', { payload }).catch(() => {
      this.error.set('Não foi possível atualizar a segunda tela.');
    });
  });
  private readonly audio = inject(EmulatorAudioService);
  private readonly inputProfiles = inject(EmulatorInputProfileService);
  private readonly screenshotGallery = inject(ScreenshotGalleryService);
  private readonly overlayPreferencesStore = inject(OverlayPreferencesService);
  private readonly japaneseTts = inject(JapaneseTtsService);
  protected readonly recording = inject(EmulatorRecordingService);
  protected readonly showRecordingOptions = signal(false);
  private readonly cheatProfiles = inject(EmulatorCheatProfileService);
  protected readonly dialogueDetection = inject(DialogueDetectionService);
  protected readonly dialogueStabilitySamples =
    signal<DialogueDetectionProfile['stabilitySamples']>(4);
  private dialogueDetectionTimer: ReturnType<typeof setInterval> | null = null;
  private pauseIntentRevision = 0;

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly statusNotice = signal('');
  protected readonly keyBindings = signal(readGameKeyBindings());
  protected readonly keyActions = GAME_KEY_ACTIONS;
  protected readonly gamepadDirectionActions = GAMEPAD_DIRECTION_ACTIONS;
  protected readonly gamepadBindings = signal(readGamepadButtonBindings());
  protected readonly inputProfile = signal<EmulatorInputProfile | null>(null);
  protected readonly screenshots = signal<ScreenshotViewModel[]>([]);
  protected readonly screenshotSort = signal<'newest' | 'oldest'>('newest');
  protected readonly displayedScreenshots = computed(() => {
    const screenshots = this.screenshots();
    return this.screenshotSort() === 'newest' ? screenshots : [...screenshots].reverse();
  });
  protected readonly showScreenshotGallery = signal(false);
  protected readonly includeOverlayInScreenshot = signal(false);
  protected readonly cheats = signal<EmulatorCheatEntry[]>([]);
  protected readonly showCheats = signal(false);
  protected readonly cheatNameInput = signal('');
  protected readonly cheatCodeInput = signal('');
  protected readonly cheatFormatInput = signal<EmulatorCheatFormat>('game_boy_auto');
  protected readonly cheatActiveCount = computed(
    () => this.cheats().filter((cheat) => cheat.enabled).length,
  );
  protected readonly availableCheatFormats = computed(() => {
    const platform = this.state.activeRom()?.platform.toLowerCase();
    return CHEAT_FORMAT_OPTIONS.filter((option) =>
      platform === 'gba'
        ? option.value.startsWith('game_advance_')
        : option.value.startsWith('game_boy_'),
    );
  });
  protected readonly saveSlots = signal<SaveSlotViewModel[]>([]);
  protected readonly renamingSaveSlotId = signal<string | null>(null);
  protected readonly saveSlotNameDraft = signal('');
  protected readonly savingSlotRename = signal(false);
  protected readonly showSaveSlots = signal(false);
  protected readonly saveSlotIds = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'];
  protected readonly gamepadButtonIndices = Array.from({ length: 16 }, (_, index) => index);
  protected readonly pendingKeyAction = signal<GameKeyAction | null>(null);
  protected readonly pendingGamepadAction = signal<GamepadAction | null>(null);
  protected readonly pendingGamepadAxisAction = signal<GamepadDirectionAction | null>(null);
  protected readonly axisCalibrationStatus = signal('');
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
  protected readonly translationGlossaryOptIn = signal(false);
  protected readonly translationStoryContextOptIn = signal(false);
  protected readonly translationBusy = signal(false);
  protected readonly translation = signal<TranslationResult | null>(null);
  protected readonly overlayPreferences = signal<OverlayPreferences>({
    ...DEFAULT_OVERLAY_PREFERENCES,
  });
  protected readonly temporaryOverlay = signal(false);
  protected readonly overlaySuppressed = signal(false);
  private readonly captureGeneration = signal(0);
  private latestRenderedFrameSequence: number | null = null;
  private latestRenderedFrameSessionId: string | null = null;
  protected readonly assistanceCaptureId = computed(() => {
    const rom = this.state.activeRom();
    return rom ? rom.sha256 + ':' + this.captureGeneration() : null;
  });
  private readonly overlayPayload = signal<OverlayPayload | null>(null);
  private overlayExpiryTimer: ReturnType<typeof setTimeout> | null = null;
  private overlayDrag: {
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originXPercent: number;
    originYPercent: number;
    romSha256: string;
    stage: HTMLElement;
    overlay: HTMLElement;
  } | null = null;
  private overlayDragChanged = false;
  private ttsPlaybackActive = false;
  private audioGainRevision = 0;
  private audioGainTransition: Promise<void> = Promise.resolve();
  private lastNativeAudioVolume: number | null = null;
  protected readonly visibleOverlayPayload = computed(() => {
    const payload = this.overlayPayload();
    const rom = this.state.activeRom();
    if (!payload || !rom || !this.translation()) {
      return null;
    }
    const current = isOverlayPayloadCurrent(payload, {
      romSha256: rom.sha256,
      sessionId: String(this.state.activeRomSession()),
      generation: this.captureGeneration(),
      sourceText: this.ocrText() ?? '',
      now: Date.now(),
      assistanceLevel: this.prefs.assistanceLevel(),
      enabled:
        !this.overlaySuppressed() &&
        (this.overlayPreferences().mode !== 'off' || this.temporaryOverlay()),
    });
    if (!current) return null;
    return payload;
  });
  protected readonly overlaySourceSegments = computed<OverlayTextSegment[]>(() => {
    const payload = this.visibleOverlayPayload();
    return payload ? segmentOverlaySource(payload.sourceText, this.tokens()) : [];
  });
  protected readonly savedVocabulary = signal<Record<string, boolean>>({});

  protected readonly viewModes: Array<{ value: EmulatorViewMode; label: string }> = [
    { value: 'balanced', label: 'Equilibrado' },
    { value: 'immersion', label: 'Imersão' },
    { value: 'study', label: 'Estudo' },
    { value: 'focus', label: 'Foco' },
  ];
  protected readonly speedModes: Array<{ value: EmulatorSpeedMode; label: string }> = [
    { value: 'half', label: '0,5×' },
    { value: 'normal', label: '1×' },
    { value: 'double', label: '2×' },
    { value: 'quadruple', label: '4×' },
  ];
  protected readonly visualFilters: Array<{ value: EmulatorVisualFilter; label: string }> = [
    { value: 'original', label: 'Original' },
    { value: 'smooth', label: 'Suave' },
    { value: 'lcd', label: 'LCD' },
    { value: 'crt', label: 'CRT' },
    { value: 'dmg', label: 'DMG' },
  ];

  protected readonly showLearningPanel = computed(() => this.prefs.emulatorViewMode() !== 'focus');
  protected readonly activeDeadzone = computed(
    () => this.inputProfile()?.deadzone ?? this.prefs.gamepadDeadzone(),
  );
  protected readonly deadzonePercent = computed(() => Math.round(this.activeDeadzone() * 100));
  protected get isAxisCalibrating(): boolean {
    return this.axisCalibrationRun !== null;
  }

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
  private activeGamepadProfileKey = '';
  private gamepadButtonsHeld = new Set<number>();
  private previousGamepadAxes: number[] = [];
  private axisCalibrationRun: {
    gameSha256: string;
    deviceId: string;
    startedAt: number;
    neutralSamples: number[][];
    minimumValues: number[];
    maximumValues: number[];
  } | null = null;
  private screenshotUrls: string[] = [];
  private saveSlotUrls: string[] = [];

  ngOnInit(): void {
    void this.state.refreshLibrary();
    void this.state.refreshLanguageRelease();
    const activeRom = this.state.activeRom();
    if (activeRom) this.loadOverlayPreferences(activeRom.sha256);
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
          const requestedSessionId = String(this.state.activeRomSession());
          const requestedRomHash = this.state.activeRom()?.sha256;
          const buffer = await this.tauri.invoke<ArrayBuffer>('read_latest_frame');
          const frame = parseFramePacketMetadata(buffer);
          if (
            frame &&
            String(this.state.activeRomSession()) === requestedSessionId &&
            this.state.activeRom()?.sha256 === requestedRomHash
          ) {
            const canvas = this.screen.nativeElement;
            if (canvas.width !== frame.width || canvas.height !== frame.height) {
              canvas.width = frame.width;
              canvas.height = frame.height;
            }
            canvas
              .getContext('2d')
              ?.putImageData(
                new ImageData(new Uint8ClampedArray(buffer, 28), frame.width, frame.height),
                0,
                0,
              );
            this.latestRenderedFrameSequence = frame.sequence;
            this.latestRenderedFrameSessionId = requestedSessionId;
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
    this.cancelStudySpeech();
    this.clearOverlayPayload();
    this.cancelTranslation();
    cancelAnimationFrame(this.animationFrame);
    if (this.sramFlushTimer) clearInterval(this.sramFlushTimer);
    this.releaseScreenshotUrls();
    this.releaseSaveSlotUrls();
    void this.recording.cancel();
    this.stopDialogueDetection();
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
    this.cancelStudySpeech();
    this.cancelTranslation();
    this.invalidateOverlayForNewSource();
    this.translationOptIn.set(false);
    this.translationContextOptIn.set(false);
    this.translationGlossaryOptIn.set(false);
    this.translationStoryContextOptIn.set(false);
    this.ocrText.set(text);
    this.companionCaptureId.set(crypto.randomUUID());
    this.companionTextSession.set(this.state.activeRomSession());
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

  protected async openCompanionWindow(): Promise<void> {
    try {
      await this.tauri.invoke('open_companion_window');
      this.companionWindowEnabled.set(true);
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected setTranslationOptIn(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    this.translationOptIn.set(enabled);
    if (!enabled) {
      this.translationContextOptIn.set(false);
      this.translationGlossaryOptIn.set(false);
      this.translationStoryContextOptIn.set(false);
      this.cancelTranslation();
    }
  }

  protected setTranslationContextOptIn(event: Event): void {
    this.translationContextOptIn.set((event.target as HTMLInputElement).checked);
  }

  protected setTranslationGlossaryOptIn(event: Event): void {
    this.translationGlossaryOptIn.set((event.target as HTMLInputElement).checked);
  }

  protected setTranslationStoryContextOptIn(event: Event): void {
    this.translationStoryContextOptIn.set((event.target as HTMLInputElement).checked);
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
    const sourceSession = this.state.activeRomSession();
    const sourceGeneration = this.captureGeneration();
    const sourceRomSha256 = this.state.activeRom()?.sha256;
    if (!sourceRomSha256) return;
    this.activeTranslationRequestId = requestId;
    this.translationBusy.set(true);
    try {
      const result = await this.tauri.invoke<TranslationResult>('translate_locally', {
        text,
        model: this.selectedTranslationModel(),
        requestId,
        includeContext: this.translationContextOptIn(),
        includeGlossary: this.translationGlossaryOptIn(),
        includeStoryContext: this.translationStoryContextOptIn(),
      });
      if (
        this.ocrText() === text &&
        this.state.activeRomSession() === sourceSession &&
        this.captureGeneration() === sourceGeneration &&
        this.state.activeRom()?.sha256 === sourceRomSha256
      ) {
        this.translation.set(result);
        this.publishOverlayPayload(
          text,
          result.text,
          sourceRomSha256,
          sourceSession,
          sourceGeneration,
        );
      }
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
    const sourceSessionId = String(sourceSession);
    this.cancelStudySpeech();
    this.cancelTranslation();
    this.invalidateOverlayForNewSource();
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
      const sourceFrameSequence =
        this.latestRenderedFrameSessionId === sourceSessionId
          ? this.latestRenderedFrameSequence
          : null;
      const sourceFrameWidth = canvas.width;
      const sourceFrameHeight = canvas.height;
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
      this.companionCaptureId.set(crypto.randomUUID());
      this.companionTextSession.set(sourceSession);
      this.ocrRawText.set(result.text);
      this.ocrRevision.set(result.modelRevision);
      this.sourceCapturePng.set(originalBlob);
      this.ocrCapture.set({
        cropSha256: '',
        roiX: sx,
        roiY: sy,
        roiWidth: sw,
        roiHeight: sh,
        frameWidth: sourceFrameWidth,
        frameHeight: sourceFrameHeight,
        frameSequence: sourceFrameSequence ?? undefined,
        preprocessing: this.prefs.ocrPreprocessing(),
        ocrElapsedMs: result.elapsedMs,
      });
      this.currentDialogId.set(null);
      this.savedVocabulary.set({});
      this.translation.set(null);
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

  protected toggleDialogueDetection(): void {
    if (this.dialogueDetection.profile().enabled) {
      this.stopDialogueDetection();
      return;
    }
    const rom = this.state.activeRom();
    const crop = this.crop();
    if (!rom || !crop) {
      this.error.set('Selecione a região do diálogo antes de ativar a detecção automática.');
      return;
    }
    if (!this.state.ocrReady()) {
      this.error.set(
        'OCR local indisponível; a captura manual continua disponível quando o worker iniciar.',
      );
      return;
    }
    const saved = this.dialogueDetection.load(rom.sha256);
    this.dialogueStabilitySamples.set(saved.stabilitySamples);
    const started = this.dialogueDetection.start(
      rom.sha256,
      this.state.activeRomSession(),
      {
        left: crop.left / 100,
        top: crop.top / 100,
        width: crop.width / 100,
        height: crop.height / 100,
      },
      this.dialogueStabilitySamples(),
    );
    if (!started) {
      this.error.set('Não foi possível salvar o perfil de detecção local deste jogo.');
      return;
    }
    this.dialogueDetectionTimer = setInterval(() => this.sampleDialogueDetection(), 250);
    this.statusNotice.set('Detecção ativa: região amostrada 4 vezes por segundo.');
  }

  protected setDialogueStability(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if (value !== 3 && value !== 4 && value !== 5 && value !== 6) return;
    this.dialogueStabilitySamples.set(value);
  }

  protected ignoreDialogueCandidate(): void {
    this.dialogueDetection.ignoreCandidate();
    this.statusNotice.set('Candidato ignorado; a detecção continua ativa nesta região.');
  }

  private sampleDialogueDetection(): void {
    const canvas = this.screen?.nativeElement;
    const rom = this.state.activeRom();
    if (!canvas || !rom) return;
    if (this.ocrBusy() || this.dialogSaving()) {
      this.dialogueDetection.recordDeferredSample();
      return;
    }
    const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height);
    if (!pixels) return;
    const candidate = this.dialogueDetection.observe(
      pixels.data,
      pixels.width,
      pixels.height,
      this.state.activeRomSession(),
    );
    if (!candidate || candidate.romSha256 !== rom.sha256) return;
    this.crop.set({
      left: candidate.region.left * 100,
      top: candidate.region.top * 100,
      width: candidate.region.width * 100,
      height: candidate.region.height * 100,
    });
    this.statusNotice.set('Diálogo estável detectado; iniciando OCR local.');
    void this.recognizeCrop();
  }

  private stopDialogueDetection(): void {
    if (this.dialogueDetectionTimer) clearInterval(this.dialogueDetectionTimer);
    this.dialogueDetectionTimer = null;
    this.dialogueDetection.stop();
  }

  protected async launchGame(game: GameSummary): Promise<void> {
    if (this.recording.status().active) {
      this.error.set('Finalize ou cancele a gravação antes de trocar de ROM.');
      return;
    }
    this.stopDialogueDetection();
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.state.activeRom()) await this.tauri.invoke('flush_sram');
      const rom = await this.tauri.invoke<RomIdentity>('launch_catalog_game', {
        sha256: game.sha256,
      });
      this.state.setActiveRom(rom);
      await this.loadCheatProfile(rom.sha256);
      await this.refreshScreenshots(rom.sha256);
      await this.refreshSaveSlots(rom.sha256);
      await this.applyEmulatorSpeed();
      this.clearCaptureReview();
      this.loadOverlayPreferences(rom.sha256);
      this.state.emulatorPaused.set(false);
      await this.promptQuickResume();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async pickRom(): Promise<void> {
    if (!this.tauri.isDesktop) return;
    if (this.recording.status().active) {
      this.error.set('Finalize ou cancele a gravação antes de trocar de ROM.');
      return;
    }
    this.stopDialogueDetection();
    this.error.set('');
    try {
      this.busy.set(true);
      if (this.state.activeRom()) {
        await this.tauri.invoke('flush_sram');
      }
      const identity = await this.tauri.invoke<RomIdentity | null>('select_and_load_rom');
      if (!identity) return;
      this.state.setActiveRom(identity);
      this.loadOverlayPreferences(identity.sha256);
      await this.loadCheatProfile(identity.sha256);
      await this.refreshScreenshots(identity.sha256);
      await this.refreshSaveSlots(identity.sha256);
      await this.applyEmulatorSpeed();
      this.state.emulatorPaused.set(false);
      this.clearCaptureReview();
      await this.promptQuickResume();
      await this.state.refreshLibrary();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  private clearCaptureReview(): void {
    this.cancelStudySpeech();
    this.invalidateOverlayForNewSource();
    this.currentDialogId.set(null);
    this.ocrText.set(null);
    this.companionCaptureId.set(crypto.randomUUID());
    this.companionTextSession.set(-1);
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

  protected async toggleVideoRecording(): Promise<void> {
    if (this.recording.status().active) {
      try {
        const path = await this.recording.stop();
        if (path) this.statusNotice.set(`Vídeo salvo localmente: ${path}`);
      } catch (error) {
        this.error.set(error instanceof Error ? error.message : String(error));
      }
      return;
    }
    const canvas = this.screen?.nativeElement;
    if (!canvas) return;
    this.busy.set(true);
    try {
      const started = await this.recording.start(canvas);
      if (!started && this.recording.status().error) {
        this.error.set(this.recording.status().error ?? 'Não foi possível iniciar a gravação.');
      }
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected toggleRecordingOptions(): void {
    this.showRecordingOptions.update((visible) => !visible);
  }

  protected setRecordingFrameRate(event: Event): void {
    const value = event.target instanceof HTMLSelectElement ? Number(event.target.value) : 0;
    this.recording.updateOptions({ frameRate: value });
  }

  protected setRecordingBitrate(event: Event): void {
    const megabits = event.target instanceof HTMLSelectElement ? Number(event.target.value) : 0;
    this.recording.updateOptions({ videoBitsPerSecond: megabits * 1_000_000 });
  }

  protected setRecordingDuration(event: Event): void {
    const seconds = event.target instanceof HTMLSelectElement ? Number(event.target.value) : 0;
    this.recording.updateOptions({ maxDurationMs: seconds * 1000 });
  }

  protected setRecordingLimit(event: Event): void {
    const megabytes = event.target instanceof HTMLSelectElement ? Number(event.target.value) : 0;
    this.recording.updateOptions({ maxBytes: megabytes * 1024 * 1024 });
  }

  protected recordingDurationLabel(): string {
    const totalSeconds = Math.floor(this.recording.status().durationMs / 1000);
    return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`;
  }

  protected setCheatName(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.cheatNameInput.set(event.target.value);
  }

  protected setCheatCode(event: Event): void {
    if (event.target instanceof HTMLTextAreaElement) this.cheatCodeInput.set(event.target.value);
  }

  protected setCheatFormat(event: Event): void {
    const value = event.target instanceof HTMLSelectElement ? event.target.value : '';
    const option = this.availableCheatFormats().find((candidate) => candidate.value === value);
    if (option) this.cheatFormatInput.set(option.value);
  }

  protected toggleCheatPanel(): void {
    this.showCheats.update((visible) => !visible);
  }

  protected async addCheat(): Promise<void> {
    const name = this.cheatNameInput().trim();
    const code = this.cheatCodeInput().trim();
    const rom = this.state.activeRom();
    if (!rom || !name || !code || name.length > 64 || code.length > 128) {
      this.error.set('Informe um nome e um código de até 128 caracteres.');
      return;
    }
    const entry: EmulatorCheatEntry = {
      id: crypto.randomUUID(),
      name,
      code,
      format: this.cheatFormatInput(),
      origin: 'manual',
      enabled: false,
    };
    try {
      await this.applyCheatList([...this.cheats(), entry]);
      this.cheatNameInput.set('');
      this.cheatCodeInput.set('');
      this.statusNotice.set(
        'Código local salvo neste perfil de jogo. Ative-o após conferir o código.',
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async setCheatEnabled(id: string, event: Event): Promise<void> {
    if (!(event.target instanceof HTMLInputElement)) return;
    const enabled = event.target.checked;
    if (
      enabled &&
      !window.confirm(
        'Códigos podem corromper o progresso. O save do cartucho será copiado para backup antes da ativação. Ativar este código?',
      )
    ) {
      event.target.checked = false;
      return;
    }
    const next = this.cheats().map((cheat) => (cheat.id === id ? { ...cheat, enabled } : cheat));
    try {
      await this.applyCheatList(next);
    } catch (error) {
      event.target.checked = !enabled;
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async removeCheat(id: string): Promise<void> {
    try {
      await this.applyCheatList(this.cheats().filter((cheat) => cheat.id !== id));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async importCheatPackage(): Promise<void> {
    const rom = this.state.activeRom();
    if (!rom) return;
    try {
      const pack = await this.tauri.invoke<EmulatorCheatPackage | null>('import_cheat_package');
      if (!pack) return;
      if (pack.platform !== rom.platform.toLowerCase()) {
        throw new Error('O pacote foi criado para outro console.');
      }
      if (
        !window.confirm(
          `Importar ${pack.cheats.length} código(s) local(is) desativado(s) para este jogo? Confira a procedência antes de ativar.`,
        )
      ) {
        return;
      }
      const existing = new Set(this.cheats().map((cheat) => `${cheat.format}:${cheat.code}`));
      const imported = pack.cheats
        .filter((cheat) => !existing.has(`${cheat.format}:${cheat.code}`))
        .map((cheat) => ({
          ...cheat,
          id: crypto.randomUUID(),
          origin: 'imported_file' as const,
          enabled: false,
        }));
      await this.applyCheatList([...this.cheats(), ...imported]);
      this.statusNotice.set(`${imported.length} código(s) importado(s) e desativado(s).`);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async exportCheatPackage(): Promise<void> {
    try {
      const exported = await this.tauri.invoke<boolean>('export_cheat_package', {
        cheats: this.cheats(),
      });
      if (exported) this.statusNotice.set('Pacote .kbc exportado localmente.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async loadCheatProfile(romSha256: string): Promise<void> {
    const stored = this.cheatProfiles.load(romSha256);
    let cheats = stored;
    if (stored.some((cheat) => cheat.enabled)) {
      const approved = window.confirm(
        'Este jogo tem códigos habilitados. KotobaBoy salvará um backup do save do cartucho antes de ativá-los. Códigos podem corromper o progresso. Continuar?',
      );
      if (!approved) cheats = stored.map((cheat) => ({ ...cheat, enabled: false }));
    }
    await this.tauri.invoke('set_emulator_cheats', { cheats });
    if (cheats !== stored && !this.cheatProfiles.save(romSha256, cheats)) {
      throw new Error('Não foi possível atualizar o perfil local de códigos.');
    }
    this.cheats.set(cheats);
    const preferredFormat = this.availableCheatFormats()[0]?.value;
    if (
      preferredFormat &&
      !this.availableCheatFormats().some((option) => option.value === this.cheatFormatInput())
    ) {
      this.cheatFormatInput.set(preferredFormat);
    }
  }

  private async applyCheatList(next: EmulatorCheatEntry[]): Promise<void> {
    const rom = this.state.activeRom();
    if (!rom) throw new Error('Nenhuma ROM está carregada.');
    if (next.length > 128) throw new Error('O limite de 128 códigos por jogo foi atingido.');
    if (
      next.some(
        (cheat) => !this.availableCheatFormats().some((format) => format.value === cheat.format),
      )
    ) {
      throw new Error('Um código usa formato incompatível com este console.');
    }
    const previous = this.cheats();
    if (!this.cheatProfiles.save(rom.sha256, next)) {
      throw new Error('Não foi possível salvar o perfil local de códigos.');
    }
    try {
      await this.tauri.invoke('set_emulator_cheats', { cheats: next });
      this.cheats.set(next);
    } catch (error) {
      this.cheatProfiles.save(rom.sha256, previous);
      throw error;
    }
  }

  protected async captureScreenshot(): Promise<void> {
    const canvas = this.screen?.nativeElement;
    const romSha256 = this.state.activeRom()?.sha256;
    if (!canvas || !romSha256) return;
    const sessionId = String(this.state.activeRomSession());
    const frameSequence =
      this.latestRenderedFrameSessionId === sessionId ? this.latestRenderedFrameSequence : null;
    try {
      const overlayRequested = this.includeOverlayInScreenshot();
      const overlay = this.translationOverlay?.nativeElement;
      const stage = this.screenStage?.nativeElement;
      if (overlayRequested && (!overlay || !stage || !this.visibleOverlayPayload())) {
        throw new Error('A legenda não está visível para incluir nesta captura.');
      }
      const image =
        overlayRequested && overlay && stage
          ? await canvasToPng(await compositeCanvasWithOverlay(canvas, stage, overlay))
          : await canvasToPng(canvas);
      const screenshot: StoredScreenshot = {
        id: crypto.randomUUID(),
        romSha256,
        capturedAt: new Date().toISOString(),
        width: canvas.width,
        height: canvas.height,
        frameSequence: frameSequence ?? undefined,
        sessionId,
        image,
      };
      await this.screenshotGallery.add(screenshot);
      this.includeOverlayInScreenshot.set(false);
      await this.recordAdventureEvent(
        'screenshot',
        'Captura de tela',
        `${canvas.width} × ${canvas.height} px`,
        romSha256,
      );
      await this.refreshScreenshots(romSha256);
      this.statusNotice.set('Captura salva na galeria local deste jogo.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.includeOverlayInScreenshot.set(false);
    }
  }

  protected setIncludeOverlayInScreenshot(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.includeOverlayInScreenshot.set(event.target.checked);
    }
  }

  protected async toggleScreenshotGallery(): Promise<void> {
    const hash = this.state.activeRom()?.sha256;
    if (!hash) return;
    this.showScreenshotGallery.update((visible) => !visible);
    if (this.showScreenshotGallery()) await this.refreshScreenshots(hash);
  }

  protected setScreenshotSort(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'newest' || value === 'oldest') this.screenshotSort.set(value);
  }

  protected async deleteScreenshot(screenshot: ScreenshotViewModel): Promise<void> {
    if (!window.confirm('Excluir esta captura local?')) return;
    try {
      await this.screenshotGallery.delete(screenshot.id);
      await this.refreshScreenshots(screenshot.romSha256);
      this.showNotice('Captura excluída da galeria local.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected exportScreenshot(screenshot: ScreenshotViewModel): void {
    const link = document.createElement('a');
    link.href = screenshot.thumbnailUrl;
    link.download = `kotobaboy-${screenshot.romSha256.slice(0, 12)}-${screenshot.capturedAt.replaceAll(':', '-')}.png`;
    link.click();
  }

  protected toggleSaveSlots(): void {
    this.showSaveSlots.update((visible) => !visible);
    const hash = this.state.activeRom()?.sha256;
    if (this.showSaveSlots() && hash) void this.refreshSaveSlots(hash);
  }

  protected saveSlotFor(slotId: string): SaveSlotViewModel | undefined {
    return this.saveSlots().find((slot) => slot.id === slotId);
  }

  protected saveSlotNameInputId(slotId: string): string {
    return `save-slot-name-${slotId}`;
  }

  protected isSaveSlotNameValid(): boolean {
    return isValidSaveSlotName(this.saveSlotNameDraft());
  }

  protected beginSaveSlotRename(slot: SaveSlotViewModel): void {
    this.renamingSaveSlotId.set(slot.id);
    this.saveSlotNameDraft.set(slot.name);
  }

  protected onSaveSlotNameInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.saveSlotNameDraft.set(event.target.value);
    }
  }

  protected cancelSaveSlotRename(): void {
    if (this.savingSlotRename()) return;
    this.renamingSaveSlotId.set(null);
    this.saveSlotNameDraft.set('');
  }

  protected async renameSaveSlot(slotId: string): Promise<void> {
    const slot = this.saveSlotFor(slotId);
    const name = this.saveSlotNameDraft().trim();
    const romSha256 = this.state.activeRom()?.sha256;
    if (!slot || !romSha256 || !isValidSaveSlotName(name) || this.savingSlotRename()) return;
    if (name === slot.name) {
      this.cancelSaveSlotRename();
      return;
    }
    this.savingSlotRename.set(true);
    try {
      await this.tauri.invoke<SaveSlot>('rename_state_slot', { slotId, name });
      this.renamingSaveSlotId.set(null);
      this.saveSlotNameDraft.set('');
      await this.refreshSaveSlots(romSha256);
      this.showNotice('Nome do slot atualizado.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.savingSlotRename.set(false);
    }
  }

  protected async saveStateSlot(slotId: string): Promise<void> {
    if (!this.saveSlotIds.includes(slotId)) return;
    const canvas = this.screen?.nativeElement;
    const romSha256 = this.state.activeRom()?.sha256;
    if (!canvas || !romSha256) return;
    if (this.saveSlotFor(slotId) && !window.confirm('Sobrescrever este slot salvo?')) return;
    try {
      const image = await canvasToPng(canvas);
      const thumbnailPng = Array.from(new Uint8Array(await image.arrayBuffer()));
      const slot = await this.tauri.invoke<SaveSlot>('save_state_slot', {
        slotId,
        name: `Ponto ${slotId.slice(-1)}`,
        thumbnailPng,
      });
      await this.recordAdventureEvent(
        'saveState',
        `Estado salvo: ${slot.name}`,
        JSON.stringify({ action: 'saved', slotId: slot.id, savedAt: slot.savedAt }),
        romSha256,
      );
      await this.refreshSaveSlots(romSha256);
      this.showNotice('Slot salvo com miniatura local.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async loadStateSlot(slotId: string): Promise<void> {
    const slot = this.saveSlotFor(slotId);
    if (
      !slot ||
      !window.confirm(
        `Carregar ${slot.name}? O estado atual será protegido em um backup local antes da restauração.`,
      )
    ) {
      return;
    }
    if (this.ocrBusy()) void this.cancelOcr();
    try {
      await this.tauri.invoke('load_state_slot', { slotId });
      this.state.invalidateActiveRomSession();
      this.clearCaptureReview();
      this.showNotice('Slot carregado.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected setQuickResumeEnabled(event: Event): void {
    this.prefs.setEmulatorQuickResume((event.target as HTMLInputElement).checked);
  }

  private async promptQuickResume(): Promise<void> {
    if (!this.prefs.emulatorQuickResume()) return;
    try {
      const available = await this.tauri.invoke<boolean>('quick_resume_available');
      if (!available || !window.confirm('Retomar do último estado salvo para esta ROM?')) return;
      await this.tauri.invoke('load_state');
      this.state.invalidateActiveRomSession();
      this.clearCaptureReview();
      this.showNotice('Estado anterior carregado.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async refreshScreenshots(romSha256: string): Promise<void> {
    try {
      const stored = await this.screenshotGallery.list(romSha256);
      this.releaseScreenshotUrls();
      const urls = stored.map((entry) => URL.createObjectURL(entry.image));
      this.screenshotUrls = urls;
      this.screenshots.set(
        stored.map((entry, index) => ({
          id: entry.id,
          romSha256: entry.romSha256,
          capturedAt: entry.capturedAt,
          width: entry.width,
          height: entry.height,
          thumbnailUrl: urls[index],
        })),
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private releaseScreenshotUrls(): void {
    for (const url of this.screenshotUrls) URL.revokeObjectURL(url);
    this.screenshotUrls = [];
  }

  private async refreshSaveSlots(romSha256: string): Promise<void> {
    try {
      const stored = await this.tauri.invoke<SaveSlot[]>('list_state_slots');
      this.releaseSaveSlotUrls();
      const urls = stored.map((slot) =>
        URL.createObjectURL(new Blob([Uint8Array.from(slot.thumbnailPng)], { type: 'image/png' })),
      );
      this.saveSlotUrls = urls;
      this.saveSlots.set(
        stored
          .filter((slot) => slot.romSha256 === romSha256)
          .map((slot, index) => ({
            ...slot,
            savedAtLabel: new Date(Number(slot.savedAt.slice(0, 13))).toLocaleString(),
            thumbnailUrl: urls[index],
          })),
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private releaseSaveSlotUrls(): void {
    for (const url of this.saveSlotUrls) URL.revokeObjectURL(url);
    this.saveSlotUrls = [];
  }

  @HostListener('window:keydown', ['$event'])
  protected onKeyDown(event: KeyboardEvent): void {
    if (this.pendingGamepadAction() && event.code === 'Escape') {
      event.preventDefault();
      this.pendingGamepadAction.set(null);
      return;
    }
    if (this.pendingGamepadAxisAction() && event.code === 'Escape') {
      event.preventDefault();
      this.pendingGamepadAxisAction.set(null);
      return;
    }
    if (this.pendingKeyAction()) {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') this.pendingKeyAction.set(null);
      else if (!event.repeat) this.finishKeyRebind(event.code);
      return;
    }
    if (isEditableElement(event.target)) return;
    if (
      event.code === 'KeyT' &&
      event.altKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.repeat &&
      this.state.activeRom()
    ) {
      event.preventDefault();
      this.toggleTemporaryOverlay();
      return;
    }
    if (event.ctrlKey && event.shiftKey && !event.altKey && !event.repeat) {
      if (event.code === 'KeyP' && this.state.activeRom()) {
        event.preventDefault();
        void this.togglePause();
        return;
      }
      if (event.code === 'KeyS' && this.state.activeRom()) {
        event.preventDefault();
        void this.saveState();
        return;
      }
      if (event.code === 'KeyL' && this.state.activeRom()) {
        event.preventDefault();
        void this.loadState();
        return;
      }
    }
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
    if (this.axisCalibrationRun) {
      this.axisCalibrationRun = null;
      this.axisCalibrationStatus.set('Calibração cancelada ao sair da janela.');
    }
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
    this.bindGamepadButton(action, button);
  }

  protected beginGamepadRebind(action: GamepadAction): void {
    this.pendingGamepadAxisAction.set(null);
    this.pendingGamepadAction.set(action);
    this.seedGamepadCaptureState();
  }

  protected beginGamepadAxisRebind(action: GamepadDirectionAction): void {
    this.pendingGamepadAction.set(null);
    this.pendingGamepadAxisAction.set(action);
    this.seedGamepadCaptureState();
  }

  private seedGamepadCaptureState(): void {
    const gamepad = Array.from(navigator.getGamepads()).find(
      (pad): pad is Gamepad => pad !== null && pad.connected,
    );
    this.gamepadButtonsHeld = new Set<number>();
    this.previousGamepadAxes = gamepad ? [...gamepad.axes] : [];
    gamepad?.buttons.forEach((button, index) => {
      if (button.pressed) this.gamepadButtonsHeld.add(index);
    });
  }

  protected beginAxisCalibration(): void {
    if (this.axisCalibrationRun) {
      this.axisCalibrationRun = null;
      this.axisCalibrationStatus.set('Calibração cancelada.');
      void this.sendKeys();
      return;
    }
    const gamepad = Array.from(navigator.getGamepads()).find(
      (pad): pad is Gamepad => pad !== null && pad.connected,
    );
    const rom = this.state.activeRom();
    if (!gamepad || !rom) {
      this.axisCalibrationStatus.set('Conecte um gamepad para calibrar os eixos.');
      return;
    }
    this.syncInputProfile(rom.sha256, gamepad.id);
    this.pendingGamepadAction.set(null);
    this.pendingGamepadAxisAction.set(null);
    const axisCount = Math.min(gamepad.axes.length, 16);
    this.axisCalibrationRun = {
      gameSha256: rom.sha256,
      deviceId: gamepad.id,
      startedAt: performance.now(),
      neutralSamples: [],
      minimumValues: Array.from({ length: axisCount }, () => 1),
      maximumValues: Array.from({ length: axisCount }, () => -1),
    };
    this.axisCalibrationStatus.set('Deixe os analógicos parados por 1 segundo.');
    void this.sendKeys();
  }

  private sampleAxisCalibration(gamepad: Gamepad, now: number): boolean {
    const run = this.axisCalibrationRun;
    if (!run) return false;
    if (
      !gamepad.connected ||
      gamepad.id !== run.deviceId ||
      this.state.activeRom()?.sha256 !== run.gameSha256
    ) {
      this.axisCalibrationRun = null;
      this.axisCalibrationStatus.set('Calibração cancelada: o jogo ou o gamepad mudou.');
      return false;
    }
    const elapsed = now - run.startedAt;
    const values = gamepad.axes
      .slice(0, 16)
      .map((value) => (Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0));
    if (elapsed < 1_000) {
      if (run.neutralSamples.length < 120) run.neutralSamples.push(values);
      if (elapsed >= 800)
        this.axisCalibrationStatus.set('Agora mova cada analógico até os dois extremos.');
    } else {
      values.forEach((value, axis) => {
        run.minimumValues[axis] = Math.min(run.minimumValues[axis] ?? value, value);
        run.maximumValues[axis] = Math.max(run.maximumValues[axis] ?? value, value);
      });
    }
    if (elapsed < 7_000) return true;

    const profile = this.inputProfile();
    if (profile?.gameSha256 === run.gameSha256 && profile.deviceId === run.deviceId) {
      const calibrations = calibrateGamepadAxes(
        run.neutralSamples,
        run.minimumValues,
        run.maximumValues,
      );
      const updated = {
        ...profile,
        axisCalibrations: { ...profile.axisCalibrations, ...calibrations },
      };
      this.inputProfile.set(updated);
      this.inputProfiles.save(updated);
      const count = Object.keys(calibrations).length;
      this.axisCalibrationStatus.set(
        count > 0
          ? `Calibração concluída: ${count} ${count === 1 ? 'eixo salvo' : 'eixos salvos'} neste perfil.`
          : 'Nenhum eixo percorreu os dois extremos; tente novamente.',
      );
    } else {
      this.axisCalibrationStatus.set('Calibração cancelada: o perfil do controle mudou.');
    }
    this.axisCalibrationRun = null;
    return false;
  }

  protected isGamepadDirection(action: GameKeyAction): action is GamepadDirectionAction {
    return this.gamepadDirectionActions.includes(action as GamepadDirectionAction);
  }

  protected beginGamepadAxisCapture(action: GameKeyAction): void {
    if (this.isGamepadDirection(action))
      this.beginGamepadAxisRebind(action as GamepadDirectionAction);
  }

  protected gamepadAxisLabel(action: GameKeyAction): string {
    if (!this.isGamepadDirection(action)) return '';
    return formatGamepadAxis(
      this.inputProfile()?.axisBindings[action] ?? DEFAULT_GAMEPAD_AXIS_BINDINGS[action],
    );
  }

  private bindGamepadButton(action: GamepadAction, button: number): void {
    const bindings = rebindGamepadButton(this.gamepadBindings(), action, button);
    this.gamepadBindings.set(bindings);
    const profile = this.inputProfile();
    if (profile) {
      const updated = { ...profile, buttonBindings: bindings };
      this.inputProfile.set(updated);
      this.inputProfiles.save(updated);
    } else {
      try {
        localStorage.setItem('kotobaboy.gamepad-button-bindings.v1', JSON.stringify(bindings));
      } catch (error) {
        this.error.set(`Não foi possível salvar os botões: ${String(error)}`);
      }
    }
    void this.sendKeys();
  }

  private bindGamepadAxis(action: GamepadDirectionAction, binding: GamepadAxisBinding): void {
    const profile = this.inputProfile();
    if (!profile) return;
    const axisBindings: GamepadAxisBindings = rebindGamepadAxis(
      profile.axisBindings,
      action,
      binding,
    );
    const updated = { ...profile, axisBindings };
    this.inputProfile.set(updated);
    this.inputProfiles.save(updated);
    this.pendingGamepadAxisAction.set(null);
    void this.sendKeys();
  }

  protected resetGamepadBindings(): void {
    this.pendingGamepadAction.set(null);
    this.pendingGamepadAxisAction.set(null);
    const profile = this.inputProfile();
    if (profile) {
      const reset = this.inputProfiles.reset(profile.gameSha256, profile.deviceId);
      this.inputProfile.set(reset);
      this.gamepadBindings.set(reset.buttonBindings);
    } else {
      this.gamepadBindings.set({ ...DEFAULT_GAMEPAD_BUTTON_BINDINGS });
      try {
        localStorage.removeItem('kotobaboy.gamepad-button-bindings.v1');
      } catch (error) {
        this.error.set(`Não foi possível redefinir os botões: ${String(error)}`);
      }
    }
    void this.sendKeys();
  }

  protected setGamepadDeadzone(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const deadzone = Number(target.value);
    const profile = this.inputProfile();
    if (profile) {
      const updated = { ...profile, deadzone: Math.max(0.1, Math.min(0.9, deadzone)) };
      this.inputProfile.set(updated);
      this.inputProfiles.save(updated);
    } else {
      this.prefs.setGamepadDeadzone(deadzone);
    }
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
          if (gamepad) {
            this.syncInputProfile(rom.sha256, gamepad.id);
            const calibrating = this.sampleAxisCalibration(gamepad, performance.now());
            const pressedButtons = new Set<number>();
            gamepad.buttons.forEach((button, index) => {
              if (button.pressed) pressedButtons.add(index);
            });
            const pendingAction = this.pendingGamepadAction();
            if (pendingAction) {
              const captured = Array.from(pressedButtons).find(
                (button) => !this.gamepadButtonsHeld.has(button),
              );
              if (captured !== undefined && captured < 32) {
                this.pendingGamepadAction.set(null);
                this.bindGamepadButton(pendingAction, captured);
              }
            }
            const pendingAxisAction = this.pendingGamepadAxisAction();
            if (pendingAxisAction) {
              const capturedAxis = gamepad.axes.findIndex(
                (value, index) =>
                  Math.abs(value) >= 0.75 && Math.abs(this.previousGamepadAxes[index] ?? 0) < 0.45,
              );
              if (capturedAxis >= 0) {
                const binding = {
                  axis: capturedAxis,
                  direction: gamepad.axes[capturedAxis] < 0 ? -1 : 1,
                } as const;
                this.bindGamepadAxis(pendingAxisAction, binding);
              }
            }
            this.previousGamepadAxes = [...gamepad.axes];
            this.gamepadButtonsHeld = pressedButtons;
            if (!calibrating && !this.axisCalibrationRun) {
              gamepadKeys = mapGamepadToKeys(
                gamepad,
                rom.platform,
                this.gamepadBindings(),
                this.inputProfile()?.deadzone ?? this.prefs.gamepadDeadzone(),
                this.inputProfile()?.axisBindings ?? DEFAULT_GAMEPAD_AXIS_BINDINGS,
                this.inputProfile()?.axisCalibrations,
              );
            }
          } else {
            this.gamepadButtonsHeld.clear();
            this.previousGamepadAxes = [];
            if (this.axisCalibrationRun) {
              this.axisCalibrationRun = null;
              this.axisCalibrationStatus.set('Calibração cancelada: gamepad desconectado.');
            }
          }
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

  private syncInputProfile(gameSha256: string, deviceId: string): void {
    const key = `${gameSha256}:${deviceId}`;
    if (this.activeGamepadProfileKey === key) return;
    this.activeGamepadProfileKey = key;
    const profile = this.inputProfiles.load(gameSha256, deviceId);
    this.inputProfile.set(profile);
    this.gamepadBindings.set(profile.buttonBindings);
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
    const revision = ++this.audioGainRevision;
    const target = this.effectiveGameAudioVolume();
    const muted = this.prefs.audioMuted();
    const start = this.lastNativeAudioVolume ?? this.prefs.audioVolume();
    this.audioGainTransition = this.audioGainTransition
      .catch(() => undefined)
      .then(async () => {
        try {
          const steps = 5;
          for (let step = 1; step <= steps; step += 1) {
            if (revision !== this.audioGainRevision) return;
            const volume = start + ((target - start) * step) / steps;
            await this.audio.setGain(volume, muted);
            this.lastNativeAudioVolume = volume;
            if (step < steps) await new Promise((resolve) => setTimeout(resolve, 16));
          }
        } catch (error) {
          this.error.set(error instanceof Error ? error.message : String(error));
        }
      });
    await this.audioGainTransition;
  }

  protected onSpeechPlaybackChanged(active: boolean): void {
    this.ttsPlaybackActive = active;
    void this.applyAudioGain();
  }

  protected onMixerPreferencesChanged(): void {
    void this.applyAudioGain();
  }

  private effectiveGameAudioVolume(): number {
    const mixer = this.japaneseTts.mixerPreferences();
    return gameVolumeForSpeech(this.prefs.audioVolume(), mixer, this.ttsPlaybackActive);
  }

  private cancelStudySpeech(): void {
    if (!this.ttsPlaybackActive) {
      this.japaneseTts.cancel();
      return;
    }
    this.japaneseTts.cancel();
    this.ttsPlaybackActive = false;
    void this.applyAudioGain();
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

  protected async advanceFrame(): Promise<void> {
    try {
      await this.tauri.invoke('advance_emulator_frame');
      this.state.invalidateActiveRomSession();
      this.showNotice('Um quadro avançado.');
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

  protected async exportSaveState(): Promise<void> {
    try {
      const exported = await this.tauri.invoke<boolean>('export_save_state');
      if (exported) this.showNotice('Estado exportado no formato KotobaBoy.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async importSaveState(): Promise<void> {
    if (!window.confirm('Importar um estado compatível vai substituir o estado atual do jogo.')) {
      return;
    }
    if (this.ocrBusy()) void this.cancelOcr();
    try {
      const imported = await this.tauri.invoke<boolean>('import_save_state');
      if (!imported) return;
      this.state.invalidateActiveRomSession();
      this.clearCaptureReview();
      this.showNotice('Estado importado. Use um slot para guardar uma cópia local.');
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
      this.clearCaptureReview();
      this.showNotice('Emulador reiniciado.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async setEmulatorSpeed(event: Event): Promise<void> {
    const value = (event.target as HTMLSelectElement).value;
    if (!isEmulatorSpeedMode(value)) return;
    const speed = value;
    try {
      await this.tauri.invoke('set_emulator_speed', { speed });
      this.prefs.setEmulatorSpeed(speed);
      this.showNotice(
        speed === 'normal'
          ? 'Velocidade normal; áudio ativado.'
          : `Velocidade ${this.speedModes.find((mode) => mode.value === speed)?.label}; áudio silenciado para evitar distorção.`,
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected setEmulatorVisualFilter(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (isEmulatorVisualFilter(value)) this.prefs.setEmulatorVisualFilter(value);
  }

  protected setOverlayMode(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const mode: OverlayMode | null =
      value === 'off' || value === 'subtitle' || value === 'bilingual' ? value : null;
    if (mode === null) return;
    this.updateOverlayPreferences({ ...this.overlayPreferences(), mode });
    this.temporaryOverlay.set(false);
    this.overlaySuppressed.set(false);
  }

  protected setOverlayPosition(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const position: OverlayPosition | null = value === 'above' || value === 'below' ? value : null;
    if (position === null) return;
    this.updateOverlayPreferences({
      ...this.overlayPreferences(),
      position,
      customPosition: false,
    });
  }

  protected beginOverlayDrag(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) return;
    const handle = event.currentTarget;
    if (!(handle instanceof HTMLButtonElement)) return;
    const rom = this.state.activeRom();
    if (!rom) return;
    const stage = handle.closest<HTMLElement>('.screen-stage');
    const overlay = handle.closest<HTMLElement>('.translation-overlay');
    if (!stage || !overlay) return;
    const stageBounds = stage.getBoundingClientRect();
    const overlayBounds = overlay.getBoundingClientRect();
    if (!stageBounds.width || !stageBounds.height) return;

    event.preventDefault();
    event.stopPropagation();
    handle.setPointerCapture(event.pointerId);
    this.overlayDrag = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originXPercent:
        ((overlayBounds.left + overlayBounds.width / 2 - stageBounds.left) / stageBounds.width) *
        100,
      originYPercent:
        ((overlayBounds.top + overlayBounds.height / 2 - stageBounds.top) / stageBounds.height) *
        100,
      romSha256: rom.sha256,
      stage,
      overlay,
    };
    this.overlayDragChanged = false;
  }

  protected moveOverlayDrag(event: PointerEvent): void {
    const drag = this.overlayDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.state.activeRom()?.sha256 !== drag.romSha256) {
      this.overlayDrag = null;
      this.overlayDragChanged = false;
      return;
    }
    const stageBounds = drag.stage.getBoundingClientRect();
    if (!stageBounds.width || !stageBounds.height) return;
    const position = clampOverlayPosition(
      {
        xPercent:
          drag.originXPercent + ((event.clientX - drag.startClientX) / stageBounds.width) * 100,
        yPercent:
          drag.originYPercent + ((event.clientY - drag.startClientY) / stageBounds.height) * 100,
      },
      stageBounds.width,
      stageBounds.height,
      drag.overlay.offsetWidth,
      drag.overlay.offsetHeight,
    );
    this.overlayPreferences.update((current) => ({
      ...current,
      customPosition: true,
      positionXPercent: position.xPercent,
      positionYPercent: position.yPercent,
    }));
    this.overlayDragChanged = true;
  }

  protected endOverlayDrag(event: PointerEvent): void {
    const drag = this.overlayDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.stopPropagation();
    const handle = event.currentTarget;
    if (handle instanceof HTMLButtonElement && handle.hasPointerCapture(event.pointerId)) {
      handle.releasePointerCapture(event.pointerId);
    }
    this.overlayDrag = null;
    if (this.overlayDragChanged && this.state.activeRom()?.sha256 === drag.romSha256) {
      this.persistOverlayPreferences();
    }
    this.overlayDragChanged = false;
  }

  protected nudgeOverlayWithKeyboard(event: KeyboardEvent): void {
    const offsets: Record<string, { x: number; y: number }> = {
      ArrowLeft: { x: -2, y: 0 },
      ArrowRight: { x: 2, y: 0 },
      ArrowUp: { x: 0, y: -2 },
      ArrowDown: { x: 0, y: 2 },
    };
    const offset = offsets[event.key];
    if (!offset) return;
    const handle = event.currentTarget;
    if (!(handle instanceof HTMLButtonElement)) return;
    const stage = handle.closest<HTMLElement>('.screen-stage');
    const overlay = handle.closest<HTMLElement>('.translation-overlay');
    if (!stage || !overlay) return;
    const stageBounds = stage.getBoundingClientRect();
    const overlayBounds = overlay.getBoundingClientRect();
    if (!stageBounds.width || !stageBounds.height) return;
    event.preventDefault();
    event.stopPropagation();
    const current = this.overlayPreferences();
    const origin = current.customPosition
      ? { xPercent: current.positionXPercent, yPercent: current.positionYPercent }
      : {
          xPercent:
            ((overlayBounds.left + overlayBounds.width / 2 - stageBounds.left) /
              stageBounds.width) *
            100,
          yPercent:
            ((overlayBounds.top + overlayBounds.height / 2 - stageBounds.top) /
              stageBounds.height) *
            100,
        };
    const position = clampOverlayPosition(
      { xPercent: origin.xPercent + offset.x, yPercent: origin.yPercent + offset.y },
      stageBounds.width,
      stageBounds.height,
      overlay.offsetWidth,
      overlay.offsetHeight,
    );
    this.updateOverlayPreferences({
      ...current,
      customPosition: true,
      positionXPercent: position.xPercent,
      positionYPercent: position.yPercent,
    });
  }

  protected setOverlayContrast(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const contrast: OverlayContrast | null =
      value === 'standard' || value === 'high' ? value : null;
    if (contrast === null) return;
    this.updateOverlayPreferences({ ...this.overlayPreferences(), contrast });
  }

  protected setOverlayFurigana(event: Event): void {
    const showFurigana = (event.target as HTMLInputElement).checked;
    this.updateOverlayPreferences({ ...this.overlayPreferences(), showFurigana });
  }

  protected resetOverlayPreferences(): void {
    this.updateOverlayPreferences({ ...DEFAULT_OVERLAY_PREFERENCES });
    this.temporaryOverlay.set(false);
    this.overlaySuppressed.set(false);
  }

  protected setOverlayOpacity(event: Event): void {
    this.updateOverlayPreferences({
      ...this.overlayPreferences(),
      opacity: Number((event.target as HTMLInputElement).value),
    });
  }

  protected setOverlayFontScale(event: Event): void {
    this.updateOverlayPreferences({
      ...this.overlayPreferences(),
      fontScale: Number((event.target as HTMLInputElement).value),
    });
  }

  protected setOverlayWidth(event: Event): void {
    this.updateOverlayPreferences({
      ...this.overlayPreferences(),
      widthPercent: Number((event.target as HTMLInputElement).value),
    });
  }

  protected setOverlayDuration(event: Event): void {
    this.updateOverlayPreferences({
      ...this.overlayPreferences(),
      durationSeconds: Number((event.target as HTMLInputElement).value),
    });
  }

  protected toggleTemporaryOverlay(): void {
    if (this.visibleOverlayPayload()) {
      this.overlaySuppressed.set(true);
      this.temporaryOverlay.set(false);
      return;
    }
    const payload = this.overlayPayload();
    if (!payload || payload.expiresAt <= Date.now() || this.prefs.assistanceLevel() < 4) {
      this.statusNotice.set(
        'Traduza o diálogo atual e habilite assistência nível 4 para mostrar a legenda.',
      );
      return;
    }
    this.overlaySuppressed.set(false);
    this.temporaryOverlay.set(true);
  }

  private updateOverlayPreferences(preferences: OverlayPreferences): void {
    this.overlayPreferences.set(preferences);
    this.persistOverlayPreferences();
  }

  private persistOverlayPreferences(): void {
    const rom = this.state.activeRom();
    if (rom) this.overlayPreferencesStore.save(rom.sha256, this.overlayPreferences());
  }

  private loadOverlayPreferences(romSha256: string): void {
    this.overlayPreferences.set(this.overlayPreferencesStore.load(romSha256));
    this.temporaryOverlay.set(false);
    this.overlaySuppressed.set(false);
  }

  private publishOverlayPayload(
    sourceText: string,
    translatedText: string,
    romSha256: string,
    session: number,
    generation: number,
  ): void {
    if (this.overlayExpiryTimer) clearTimeout(this.overlayExpiryTimer);
    const capture = this.ocrCapture();
    this.overlayPayload.set({
      romSha256,
      sessionId: String(session),
      generation,
      frameSequence: capture?.frameSequence ?? null,
      sourceText,
      translatedText,
      expiresAt: Date.now() + this.overlayPreferences().durationSeconds * 1_000,
      roi: capture
        ? {
            x: capture.roiX,
            y: capture.roiY,
            width: capture.roiWidth,
            height: capture.roiHeight,
            frameWidth: capture.frameWidth,
            frameHeight: capture.frameHeight,
          }
        : null,
    });
    this.overlayExpiryTimer = setTimeout(() => {
      this.overlayPayload.set(null);
      this.temporaryOverlay.set(false);
    }, this.overlayPreferences().durationSeconds * 1_000);
  }

  private invalidateOverlayForNewSource(): void {
    this.captureGeneration.update((generation) => generation + 1);
    this.clearOverlayPayload();
  }

  private clearOverlayPayload(): void {
    if (this.overlayExpiryTimer) clearTimeout(this.overlayExpiryTimer);
    this.overlayExpiryTimer = null;
    this.overlayPayload.set(null);
    this.temporaryOverlay.set(false);
    this.overlaySuppressed.set(false);
  }

  protected async setRewindEnabled(event: Event): Promise<void> {
    const enabled = (event.target as HTMLInputElement).checked;
    const previous = this.prefs.emulatorRewindEnabled();
    this.prefs.setEmulatorRewindEnabled(enabled);
    try {
      await this.tauri.invoke('set_emulator_rewind_policy', { enabled });
    } catch (error) {
      this.prefs.setEmulatorRewindEnabled(previous);
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected async rewindOneSnapshot(): Promise<void> {
    if (this.ocrBusy()) void this.cancelOcr();
    try {
      await this.tauri.invoke('rewind_emulator');
      const romSha256 = this.state.activeRom()?.sha256;
      if (romSha256) {
        await this.recordAdventureEvent(
          'rewind',
          'Estado anterior restaurado',
          'Retrocesso de um snapshot em memória.',
          romSha256,
        );
      }
      this.state.invalidateActiveRomSession();
      this.state.emulatorPaused.set(true);
      this.clearCaptureReview();
      const canvas = this.screen?.nativeElement;
      canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      this.showNotice('Estado restaurado; o jogo ficou pausado.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async recordAdventureEvent(
    eventType: 'screenshot' | 'saveState' | 'rewind',
    title: string,
    detail: string,
    gameSha256: string,
  ): Promise<void> {
    await this.tauri.invoke('record_emulator_timeline_event', {
      eventId: crypto.randomUUID(),
      eventType,
      gameSha256,
      title,
      detail,
    });
  }

  private async applyEmulatorSpeed(): Promise<void> {
    try {
      await this.tauri.invoke('set_emulator_speed', { speed: this.prefs.emulatorSpeed() });
      await this.tauri.invoke('set_emulator_rewind_policy', {
        enabled: this.prefs.emulatorRewindEnabled(),
      });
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

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((image) => {
      if (image) resolve(image);
      else reject(new Error('Não foi possível criar a captura PNG.'));
    }, 'image/png');
  });
}
