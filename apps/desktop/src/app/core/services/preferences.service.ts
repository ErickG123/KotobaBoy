import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';
import type { OcrPreprocessing } from '../../shared/models/ocr-image.model';
import type {
  AssistanceLevel,
  AssistanceMode,
  AppTheme,
  EmulatorSpeedMode,
  EmulatorVisualFilter,
  EmulatorViewMode,
  JlptTarget,
  UiDensity,
} from '../../shared/models/preferences.model';

const STORAGE_KEYS = {
  sidebarCollapsed: 'kotobaboy.ui.sidebar-collapsed.v1',
  theme: 'kotobaboy.ui.theme.v1',
  density: 'kotobaboy.ui.density.v1',
  jpScale: 'kotobaboy.ui.jp-scale.v1',
  showFurigana: 'kotobaboy.ui.show-furigana.v1',
  pixelPerfect: 'kotobaboy.ui.pixel-perfect.v1',
  integerScale: 'kotobaboy.ui.integer-scale.v1',
  reduceMotion: 'kotobaboy.ui.reduce-motion.v1',
  emulatorViewMode: 'kotobaboy.ui.emulator-view-mode.v1',
  emulatorSplit: 'kotobaboy.ui.emulator-split.v1',
  pauseOnCapture: 'kotobaboy.pause-on-ocr-capture.v1',
  immersionMode: 'kotobaboy.immersion-mode.v1',
  ocrPreprocessing: 'kotobaboy.ocr-preprocessing.v1',
  audioVolume: 'kotobaboy.audio.volume.v1',
  audioMuted: 'kotobaboy.audio.muted.v1',
  emulatorSpeed: 'kotobaboy.emulator.speed.v1',
  emulatorVisualFilter: 'kotobaboy.emulator.visual-filter.v1',
  gamepadDeadzone: 'kotobaboy.emulator.gamepad-deadzone.v1',
  emulatorRewindEnabled: 'kotobaboy.emulator.rewind-enabled.v1',
  emulatorQuickResume: 'kotobaboy.emulator.quick-resume.v1',
  assistanceLevel: 'kotobaboy.study.assistance-level.v1',
  assistanceMode: 'kotobaboy.study.assistance-mode.v1',
  jlptTarget: 'kotobaboy.study.jlpt-target.v1',
  adaptiveFurigana: 'kotobaboy.study.adaptive-furigana.v1',
  revealHistoryOptIn: 'kotobaboy.study.reveal-history-opt-in.v1',
  revealKnowledgeMapOptIn: 'kotobaboy.study.reveal-knowledge-map-opt-in.v1',
} as const;

function readString<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const val = localStorage.getItem(key) as T | null;
    return val && allowed.includes(val) ? val : fallback;
  } catch {
    return fallback;
  }
}

function readBoolean(key: string, fallback: boolean): boolean {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val === 'true';
  } catch {
    return fallback;
  }
}

function readNumber(key: string, min: number, max: number, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function readAssistanceLevel(key: string): AssistanceLevel {
  const saved = readString(key, ['0', '1', '2', '3', '4'] as const, '0');
  switch (saved) {
    case '1':
      return 1;
    case '2':
      return 2;
    case '3':
      return 3;
    case '4':
      return 4;
    default:
      return 0;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* LocalStorage may be restricted in sandboxed contexts. */
  }
}

@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly document = inject(DOCUMENT);

  readonly sidebarCollapsed = signal(readBoolean(STORAGE_KEYS.sidebarCollapsed, false));
  readonly theme = signal<AppTheme>(readString(STORAGE_KEYS.theme, ['dark', 'light'], 'dark'));
  readonly uiDensity = signal<UiDensity>(
    readString(STORAGE_KEYS.density, ['comfortable', 'compact'], 'comfortable'),
  );
  readonly jpFontScale = signal(readNumber(STORAGE_KEYS.jpScale, 0.85, 1.4, 1));
  readonly showFurigana = signal(readBoolean(STORAGE_KEYS.showFurigana, true));
  readonly pixelPerfect = signal(readBoolean(STORAGE_KEYS.pixelPerfect, true));
  readonly integerScale = signal(readBoolean(STORAGE_KEYS.integerScale, false));
  readonly reduceMotion = signal(readBoolean(STORAGE_KEYS.reduceMotion, false));
  readonly emulatorViewMode = signal<EmulatorViewMode>(
    readString(
      STORAGE_KEYS.emulatorViewMode,
      ['balanced', 'immersion', 'study', 'focus'],
      'balanced',
    ),
  );
  readonly emulatorSplitPercent = signal(readNumber(STORAGE_KEYS.emulatorSplit, 38, 76, 58));
  readonly pauseOnCapture = signal(readBoolean(STORAGE_KEYS.pauseOnCapture, false));
  readonly immersionMode = signal(readBoolean(STORAGE_KEYS.immersionMode, false));
  readonly ocrPreprocessing = signal<OcrPreprocessing>(
    readString(
      STORAGE_KEYS.ocrPreprocessing,
      ['original', 'nearest-2x', 'nearest-4x', 'nearest-6x', 'gray-contrast-4x', 'threshold-4x'],
      'original',
    ),
  );
  readonly audioVolume = signal(readNumber(STORAGE_KEYS.audioVolume, 0, 1, 0.8));
  readonly audioMuted = signal(readBoolean(STORAGE_KEYS.audioMuted, false));
  readonly emulatorSpeed = signal<EmulatorSpeedMode>(
    readString(STORAGE_KEYS.emulatorSpeed, ['half', 'normal', 'double', 'quadruple'], 'normal'),
  );
  readonly emulatorVisualFilter = signal<EmulatorVisualFilter>(
    readString(
      STORAGE_KEYS.emulatorVisualFilter,
      ['original', 'smooth', 'lcd', 'crt', 'dmg'],
      'original',
    ),
  );
  readonly gamepadDeadzone = signal(readNumber(STORAGE_KEYS.gamepadDeadzone, 0.1, 0.9, 0.5));
  readonly emulatorRewindEnabled = signal(readBoolean(STORAGE_KEYS.emulatorRewindEnabled, false));
  readonly emulatorQuickResume = signal(readBoolean(STORAGE_KEYS.emulatorQuickResume, false));
  readonly revealHistoryOptIn = signal(readBoolean(STORAGE_KEYS.revealHistoryOptIn, false));
  readonly revealKnowledgeMapOptIn = signal(
    readBoolean(STORAGE_KEYS.revealKnowledgeMapOptIn, false),
  );
  readonly adaptiveFurigana = signal(readBoolean(STORAGE_KEYS.adaptiveFurigana, false));
  readonly assistanceLevel = signal<AssistanceLevel>(
    readAssistanceLevel(STORAGE_KEYS.assistanceLevel),
  );
  readonly assistanceMode = signal<AssistanceMode>(
    readString(
      STORAGE_KEYS.assistanceMode,
      ['manual', 'assisted', 'immersion', 'study', 'jlpt'],
      'manual',
    ),
  );
  readonly jlptTarget = signal<JlptTarget>(
    readString(STORAGE_KEYS.jlptTarget, ['N5', 'N4', 'N3', 'N2', 'N1'], 'N5'),
  );
  readonly baseAssistanceLevel = signal<AssistanceLevel>(this.assistanceLevel());

  constructor() {
    this.syncRootAttributes();
    effect(() => {
      this.syncRootAttributes();
    });
  }

  private syncRootAttributes(): void {
    const root = this.document.documentElement;
    root.setAttribute('data-theme', this.theme());
    root.setAttribute('data-density', this.uiDensity());
    root.setAttribute('data-reduce-motion', String(this.reduceMotion()));
    root.style.setProperty('--kb-jp-scale', String(this.jpFontScale()));
  }

  toggleSidebar(): void {
    const next = !this.sidebarCollapsed();
    this.sidebarCollapsed.set(next);
    writeStorage(STORAGE_KEYS.sidebarCollapsed, String(next));
  }

  setTheme(theme: AppTheme): void {
    this.theme.set(theme);
    writeStorage(STORAGE_KEYS.theme, theme);
    this.syncRootAttributes();
  }

  setUiDensity(density: UiDensity): void {
    this.uiDensity.set(density);
    writeStorage(STORAGE_KEYS.density, density);
    this.syncRootAttributes();
  }

  setJpFontScale(scale: number): void {
    const clamped = Math.max(0.85, Math.min(1.4, scale));
    this.jpFontScale.set(clamped);
    writeStorage(STORAGE_KEYS.jpScale, String(clamped));
    this.syncRootAttributes();
  }

  setShowFurigana(enabled: boolean): void {
    this.showFurigana.set(enabled);
    writeStorage(STORAGE_KEYS.showFurigana, String(enabled));
  }

  setRevealHistoryOptIn(enabled: boolean): void {
    this.revealHistoryOptIn.set(enabled);
    writeStorage(STORAGE_KEYS.revealHistoryOptIn, String(enabled));
  }
  setRevealKnowledgeMapOptIn(enabled: boolean): void {
    this.revealKnowledgeMapOptIn.set(enabled);
    writeStorage(STORAGE_KEYS.revealKnowledgeMapOptIn, String(enabled));
  }
  setAssistanceLevel(level: AssistanceLevel): void {
    if (![0, 1, 2, 3, 4].includes(level)) return;
    this.assistanceLevel.set(level);
    this.baseAssistanceLevel.set(level);
    writeStorage(STORAGE_KEYS.assistanceLevel, String(level));
  }

  setAdaptiveFurigana(enabled: boolean): void {
    this.adaptiveFurigana.set(enabled);
    writeStorage(STORAGE_KEYS.adaptiveFurigana, String(enabled));
  }

  applyAssistanceLevel(level: AssistanceLevel): void {
    if (![0, 1, 2, 3, 4].includes(level)) return;
    this.assistanceLevel.set(level);
  }

  setAssistanceMode(mode: AssistanceMode): void {
    if (!['manual', 'assisted', 'immersion', 'study', 'jlpt'].includes(mode)) return;
    this.assistanceMode.set(mode);
    writeStorage(STORAGE_KEYS.assistanceMode, mode);
  }

  setJlptTarget(target: JlptTarget): void {
    if (!['N5', 'N4', 'N3', 'N2', 'N1'].includes(target)) return;
    this.jlptTarget.set(target);
    writeStorage(STORAGE_KEYS.jlptTarget, target);
  }

  setPixelPerfect(enabled: boolean): void {
    this.pixelPerfect.set(enabled);
    writeStorage(STORAGE_KEYS.pixelPerfect, String(enabled));
  }

  setIntegerScale(enabled: boolean): void {
    this.integerScale.set(enabled);
    writeStorage(STORAGE_KEYS.integerScale, String(enabled));
  }

  setReduceMotion(enabled: boolean): void {
    this.reduceMotion.set(enabled);
    writeStorage(STORAGE_KEYS.reduceMotion, String(enabled));
    this.syncRootAttributes();
  }

  setEmulatorViewMode(mode: EmulatorViewMode): void {
    this.emulatorViewMode.set(mode);
    writeStorage(STORAGE_KEYS.emulatorViewMode, mode);
    if (mode === 'immersion') {
      this.setImmersionMode(true);
    } else if (mode === 'study') {
      this.setImmersionMode(false);
    }
  }

  setEmulatorSplitPercent(percent: number): void {
    const clamped = Math.round(Math.max(38, Math.min(76, percent)));
    this.emulatorSplitPercent.set(clamped);
    writeStorage(STORAGE_KEYS.emulatorSplit, String(clamped));
  }

  resetEmulatorSplitPercent(): void {
    this.setEmulatorSplitPercent(58);
  }

  setPauseOnCapture(enabled: boolean): void {
    this.pauseOnCapture.set(enabled);
    writeStorage(STORAGE_KEYS.pauseOnCapture, String(enabled));
  }

  setImmersionMode(enabled: boolean): void {
    this.immersionMode.set(enabled);
    writeStorage(STORAGE_KEYS.immersionMode, String(enabled));
  }

  setOcrPreprocessing(mode: OcrPreprocessing): void {
    this.ocrPreprocessing.set(mode);
    writeStorage(STORAGE_KEYS.ocrPreprocessing, mode);
  }

  setAudioVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.audioVolume.set(clamped);
    writeStorage(STORAGE_KEYS.audioVolume, String(clamped));
  }

  setAudioMuted(muted: boolean): void {
    this.audioMuted.set(muted);
    writeStorage(STORAGE_KEYS.audioMuted, String(muted));
  }

  setEmulatorSpeed(speed: EmulatorSpeedMode): void {
    this.emulatorSpeed.set(speed);
    writeStorage(STORAGE_KEYS.emulatorSpeed, speed);
  }

  setEmulatorVisualFilter(filter: EmulatorVisualFilter): void {
    this.emulatorVisualFilter.set(filter);
    writeStorage(STORAGE_KEYS.emulatorVisualFilter, filter);
  }

  setGamepadDeadzone(deadzone: number): void {
    const clamped = Math.max(0.1, Math.min(0.9, deadzone));
    this.gamepadDeadzone.set(clamped);
    writeStorage(STORAGE_KEYS.gamepadDeadzone, String(clamped));
  }

  setEmulatorRewindEnabled(enabled: boolean): void {
    this.emulatorRewindEnabled.set(enabled);
    writeStorage(STORAGE_KEYS.emulatorRewindEnabled, String(enabled));
  }

  setEmulatorQuickResume(enabled: boolean): void {
    this.emulatorQuickResume.set(enabled);
    writeStorage(STORAGE_KEYS.emulatorQuickResume, String(enabled));
  }
}
