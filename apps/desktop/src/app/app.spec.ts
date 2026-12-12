import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { App } from './app.component';
import { PreferencesService } from './core/services/preferences.service';
import {
  combineInputMasks,
  DEFAULT_GAMEPAD_BUTTON_BINDINGS,
  DEFAULT_GAME_KEY_BINDINGS,
  mapGamepadToKeys,
  rebindGameKey,
  rebindGamepadButton,
} from './core/utils/input-mapping';
import { parsePcmPacket } from './features/emulator/utils/pcm-audio.util';
import { EmulatorAudioService } from './features/emulator/services/emulator-audio.service';
import { AssistanceRevealService } from './features/emulator/services/assistance-reveal.service';
import { TauriBridgeService } from './core/services/tauri-bridge.service';
import { AppStateService } from './core/services/app-state.service';
import type { RomIdentity } from './shared/models/game.model';
import { vi } from 'vitest';
import {
  classifyPartOfSpeech,
  JapaneseLearningPanelComponent,
  jlptBadgeTone,
} from './features/emulator/japanese-learning-panel.component';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('creates the desktop shell', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('labels browser rendering as a preview instead of claiming desktop services', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Prévia web');
    expect(fixture.nativeElement.textContent).toContain('não está conectada ao runtime desktop');
  });

  it('toggles sidebar collapsed state and persists preference', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const prefs = TestBed.inject(PreferencesService);
    expect(prefs.sidebarCollapsed()).toBe(false);
    const btn = fixture.nativeElement.querySelector('.collapse-btn') as HTMLButtonElement;
    btn.click();
    fixture.detectChanges();
    expect(prefs.sidebarCollapsed()).toBe(true);
    expect(localStorage.getItem('kotobaboy.ui.sidebar-collapsed.v1')).toBe('true');
    expect(fixture.nativeElement.querySelector('.app-shell').classList).toContain(
      'sidebar-collapsed',
    );
  });
});

describe('PreferencesService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists view mode, split percent bounds, theme, and immersion mode', () => {
    const prefs = TestBed.inject(PreferencesService);
    prefs.setEmulatorViewMode('study');
    expect(prefs.emulatorViewMode()).toBe('study');
    expect(prefs.immersionMode()).toBe(false);

    prefs.setEmulatorViewMode('immersion');
    expect(prefs.immersionMode()).toBe(true);

    prefs.setEmulatorSplitPercent(10);
    expect(prefs.emulatorSplitPercent()).toBe(38);
    prefs.setEmulatorSplitPercent(99);
    expect(prefs.emulatorSplitPercent()).toBe(76);
    prefs.resetEmulatorSplitPercent();
    expect(prefs.emulatorSplitPercent()).toBe(58);

    prefs.setTheme('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    prefs.setTheme('dark');
  });
});

describe('AppStateService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AppStateService, { provide: TauriBridgeService, useValue: { isDesktop: false } }],
    });
  });

  it('uses a new session generation when the same ROM is loaded again or reset', () => {
    const state = TestBed.inject(AppStateService);
    const rom: RomIdentity = {
      sha256: 'a'.repeat(64),
      platform: 'gb',
      sizeBytes: 32_768,
    };

    state.setActiveRom(rom);
    const firstSession = state.activeRomSession();
    state.setActiveRom({ ...rom });
    expect(state.activeRomSession()).toBe(firstSession + 1);
    state.invalidateActiveRomSession();
    expect(state.activeRomSession()).toBe(firstSession + 2);
    expect(state.activeRom()?.sha256).toBe(rom.sha256);
  });
});

describe('EmulatorAudioService', () => {
  it('configures the native audio output without transporting PCM through Tauri', async () => {
    const calls: Array<{ command: string; payload: unknown }> = [];
    TestBed.configureTestingModule({
      providers: [
        EmulatorAudioService,
        {
          provide: TauriBridgeService,
          useValue: {
            isDesktop: true,
            invoke: async (command: string, payload: unknown) => {
              calls.push({ command, payload });
            },
          },
        },
      ],
    });

    const audio = TestBed.inject(EmulatorAudioService);
    expect(await audio.activate(0.5, false)).toBeNull();
    await audio.setGain(0.25, true);

    expect(calls).toEqual([
      { command: 'set_audio_volume', payload: { volume: 0.5 } },
      { command: 'set_audio_muted', payload: { muted: false } },
      { command: 'set_audio_volume', payload: { volume: 0.25 } },
      { command: 'set_audio_muted', payload: { muted: true } },
    ]);
    expect(calls.some((call) => call.command === 'read_audio_samples')).toBe(false);
  });

  it('reports native output configuration failures', async () => {
    TestBed.configureTestingModule({
      providers: [
        EmulatorAudioService,
        {
          provide: TauriBridgeService,
          useValue: {
            isDesktop: true,
            invoke: async () => {
              throw new Error('audio runtime unavailable');
            },
          },
        },
      ],
    });

    const audio = TestBed.inject(EmulatorAudioService);
    expect(await audio.activate(0.5, false)).toContain('audio runtime unavailable');
  });
});
describe('JapaneseLearningPanelComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [JapaneseLearningPanelComponent],
      providers: [{ provide: TauriBridgeService, useValue: { invoke: vi.fn(async () => true) } }],
    }).compileComponents();
  });

  it('renders empty state when no OCR text is present', () => {
    const fixture = TestBed.createComponent(JapaneseLearningPanelComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhuma fala capturada');
  });

  it('renders furigana ruby elements and hides translation in immersion mode', () => {
    const fixture = TestBed.createComponent(JapaneseLearningPanelComponent);
    const prefs = TestBed.inject(PreferencesService);
    prefs.setShowFurigana(true);
    prefs.setImmersionMode(false);
    prefs.setAssistanceLevel(4);
    prefs.setAssistanceMode('study');

    fixture.componentRef.setInput('ocrText', '猫を見る');
    fixture.componentRef.setInput('tokens', [
      {
        surface: '猫',
        dictionaryVersion: 'ipadic',
        startByte: 0,
        endByte: 3,
        startUtf16: 0,
        endUtf16: 1,
        lemma: '猫',
        reading: 'ネコ',
        partOfSpeech: '名詞-一般',
        conjugationType: null,
        conjugationForm: null,
        grammarHints: [],
        estimatedJlpt: 'N5',
      },
    ]);
    fixture.componentRef.setInput('translation', {
      text: 'Ver o gato',
      model: 'qwen2.5:3b',
      provider: 'ollama',
      providerVersion: '0.1',
      context: '',
      uncertain: false,
    });
    fixture.detectChanges();

    const ruby = fixture.nativeElement.querySelector('ruby');
    expect(ruby?.textContent).toContain('猫');
    expect(ruby?.querySelector('rt')?.textContent).toBe('ネコ');
    expect(fixture.nativeElement.textContent).toContain('Ver o gato');

    prefs.setImmersionMode(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Modo imersão ativo');
    expect(fixture.nativeElement.textContent).not.toContain('Ver o gato');
  });

  it('selects a token to display its details and classifies POS / JLPT', () => {
    const fixture = TestBed.createComponent(JapaneseLearningPanelComponent);
    TestBed.inject(PreferencesService).setAssistanceLevel(2);
    fixture.componentRef.setInput('ocrText', '走る');
    fixture.componentRef.setInput('tokens', [
      {
        surface: '走る',
        dictionaryVersion: 'ipadic',
        startByte: 0,
        endByte: 6,
        startUtf16: 0,
        endUtf16: 2,
        lemma: '走る',
        reading: 'ハシル',
        partOfSpeech: '動詞-自立',
        conjugationType: '五段・ラ行',
        conjugationForm: '基本形',
        grammarHints: [],
        estimatedJlpt: 'N5',
      },
    ]);
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('.token-chip') as HTMLButtonElement;
    chip.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.token-detail')?.textContent).toContain('Verbo');
    expect(fixture.nativeElement.querySelector('.token-detail')?.textContent).toContain('JLPT ~N5');
    expect(classifyPartOfSpeech('名詞-一般')).toBe('noun');
    expect(jlptBadgeTone('N3')).toBe('n3');
  });

  it('filters JLPT analysis chips by sourced level without changing the original text', () => {
    const fixture = TestBed.createComponent(JapaneseLearningPanelComponent);
    TestBed.inject(PreferencesService).setAssistanceLevel(2);
    fixture.componentRef.setInput('ocrText', '猫を見る犬');
    const baseToken = {
      dictionaryVersion: 'ipadic',
      startByte: 0,
      endByte: 3,
      startUtf16: 0,
      endUtf16: 1,
      lemma: '語',
      reading: 'ご',
      partOfSpeech: '名詞-一般',
      conjugationType: null,
      conjugationForm: null,
      grammarHints: [],
    };
    fixture.componentRef.setInput('tokens', [
      { ...baseToken, surface: '猫', estimatedJlpt: 'N5' },
      { ...baseToken, surface: '犬', estimatedJlpt: 'N4' },
      { ...baseToken, surface: '見る', estimatedJlpt: null, startUtf16: 2 },
    ]);
    fixture.detectChanges();

    const mode = fixture.nativeElement.querySelector(
      'select[aria-label="Modo pedagógico"]',
    ) as HTMLSelectElement;
    mode.value = 'jlpt';
    mode.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const target = fixture.nativeElement.querySelector(
      'select[aria-label="Nível JLPT alvo"]',
    ) as HTMLSelectElement;
    target.value = 'N4';
    target.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.token-chip')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.token-chip')?.textContent).toContain('犬');
    const originalTokens = fixture.nativeElement.querySelector('.japanese-reading')?.textContent;
    expect(originalTokens).toContain('猫');
    expect(originalTokens).toContain('見る');
    expect(originalTokens).toContain('犬');
  });

  it('records an opted-in token reading reveal against the active learner profile', async () => {
    localStorage.setItem('kotobaboy.learning.active-profile.v1', 'profile-a');
    const prefs = TestBed.inject(PreferencesService);
    prefs.setAssistanceLevel(1);
    prefs.setRevealKnowledgeMapOptIn(true);
    const bridge = TestBed.inject(TauriBridgeService);
    const invoke = vi.spyOn(bridge, 'invoke');
    const fixture = TestBed.createComponent(JapaneseLearningPanelComponent);
    fixture.componentRef.setInput('rom', {
      sha256: 'a'.repeat(64),
      platform: 'gb',
      sizeBytes: 32_768,
    });
    fixture.componentRef.setInput('captureId', 'a'.repeat(64) + ':1');
    fixture.componentRef.setInput('dialogId', 42);
    fixture.componentRef.setInput('ocrText', 'çŒ«');
    fixture.componentRef.setInput('tokens', [
      {
        surface: 'çŒ«',
        dictionaryVersion: 'ipadic',
        startByte: 0,
        endByte: 3,
        startUtf16: 0,
        endUtf16: 1,
        lemma: 'çŒ«',
        reading: 'ãƒã‚³',
        partOfSpeech: 'åè©ž-ä¸€èˆ¬',
        conjugationType: null,
        conjugationForm: null,
        grammarHints: [],
        estimatedJlpt: 'N5',
      },
    ]);
    fixture.detectChanges();
    const chip = fixture.nativeElement.querySelector('.plain-token') as HTMLButtonElement;
    chip.click();
    await fixture.whenStable();

    expect(invoke).toHaveBeenCalledWith(
      'record_learning_evidence',
      expect.objectContaining({
        evidence: expect.objectContaining({
          eventId: `assistance:${'a'.repeat(64)}:1:token-0`,
          profileId: 'profile-a',
          item: { itemType: 'lexeme', lemma: 'çŒ«', reading: 'ãƒã‚³', senseKey: null },
          dimension: 'reading',
          eventType: 'reveal',
          correct: null,
          gameSha256: 'a'.repeat(64),
          dialogId: 42,
        }),
      }),
    );
  });

  it('does not persist reading reveals to a profile without its separate consent', async () => {
    localStorage.setItem('kotobaboy.learning.active-profile.v1', 'profile-a');
    TestBed.inject(PreferencesService).setAssistanceLevel(1);
    const invoke = vi.spyOn(TestBed.inject(TauriBridgeService), 'invoke');
    const fixture = TestBed.createComponent(JapaneseLearningPanelComponent);
    fixture.componentRef.setInput('rom', {
      sha256: 'a'.repeat(64),
      platform: 'gb',
      sizeBytes: 32_768,
    });
    fixture.componentRef.setInput('captureId', 'a'.repeat(64) + ':1');
    fixture.componentRef.setInput('ocrText', 'çŒ«');
    fixture.componentRef.setInput('tokens', [
      {
        surface: 'çŒ«',
        dictionaryVersion: 'ipadic',
        startByte: 0,
        endByte: 3,
        startUtf16: 0,
        endUtf16: 1,
        lemma: 'çŒ«',
        reading: 'ãƒã‚³',
        partOfSpeech: 'åè©ž-ä¸€èˆ¬',
        conjugationType: null,
        conjugationForm: null,
        grammarHints: [],
        estimatedJlpt: 'N5',
      },
    ]);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.plain-token') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('keeps furigana, vocabulary help and translations out of level zero', () => {
    const fixture = TestBed.createComponent(JapaneseLearningPanelComponent);
    const prefs = TestBed.inject(PreferencesService);
    prefs.setAssistanceLevel(0);
    fixture.componentRef.setInput('ocrText', '猫を見る');
    fixture.componentRef.setInput('tokens', [
      {
        surface: '猫',
        dictionaryVersion: 'ipadic',
        startByte: 0,
        endByte: 3,
        startUtf16: 0,
        endUtf16: 1,
        lemma: '猫',
        reading: 'ねこ',
        partOfSpeech: '名詞-一般',
        conjugationType: null,
        conjugationForm: null,
        grammarHints: [],
        estimatedJlpt: null,
      },
    ]);
    fixture.componentRef.setInput('translation', {
      text: 'gato',
      model: 'local',
      provider: 'Ollama',
      providerVersion: 'v1',
      context: '',
      uncertain: false,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('ruby')).toBeNull();
    expect(fixture.nativeElement.querySelector('.token-detail')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('猫を見る');
    expect(fixture.nativeElement.textContent).not.toContain('gato');
  });

  it('can hide and reveal a token reading again and records reveals only after opt-in', () => {
    const fixture = TestBed.createComponent(JapaneseLearningPanelComponent);
    const prefs = TestBed.inject(PreferencesService);
    const revealHistory = TestBed.inject(AssistanceRevealService);
    prefs.setAssistanceLevel(2);
    prefs.setAssistanceMode('study');
    prefs.setRevealHistoryOptIn(true);
    fixture.componentRef.setInput('captureId', 'rom-sha:4');
    fixture.componentRef.setInput('ocrText', '猫');
    fixture.componentRef.setInput('tokens', [
      {
        surface: '猫',
        dictionaryVersion: 'ipadic',
        startByte: 0,
        endByte: 3,
        startUtf16: 0,
        endUtf16: 1,
        lemma: '猫',
        reading: 'ねこ',
        partOfSpeech: '名詞-一般',
        conjugationType: null,
        conjugationForm: null,
        grammarHints: [],
        estimatedJlpt: null,
      },
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('ruby')).not.toBeNull();
    const visibleToken = fixture.nativeElement.querySelector('.ruby-token') as HTMLButtonElement;
    visibleToken.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('ruby')).toBeNull();

    const hiddenToken = fixture.nativeElement.querySelector('.plain-token') as HTMLButtonElement;
    hiddenToken.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('ruby rt')?.textContent).toBe('ねこ');
    expect(revealHistory.events()).toHaveLength(1);
    expect(revealHistory.events()[0]?.consented).toBe(true);
    expect(JSON.stringify(revealHistory.events())).not.toContain('猫');

    fixture.componentRef.setInput('captureId', 'rom-sha:5');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('ruby rt')?.textContent).toBe('ねこ');
  });

  it('does not retain reveal events when local history consent is disabled', () => {
    const fixture = TestBed.createComponent(JapaneseLearningPanelComponent);
    const prefs = TestBed.inject(PreferencesService);
    const revealHistory = TestBed.inject(AssistanceRevealService);
    prefs.setAssistanceLevel(1);
    prefs.setRevealHistoryOptIn(false);
    fixture.componentRef.setInput('captureId', 'rom-sha:5');
    fixture.componentRef.setInput('ocrText', '猫');
    fixture.componentRef.setInput('tokens', [
      {
        surface: '猫',
        dictionaryVersion: 'ipadic',
        startByte: 0,
        endByte: 3,
        startUtf16: 0,
        endUtf16: 1,
        lemma: '猫',
        reading: 'ねこ',
        partOfSpeech: '名詞-一般',
        conjugationType: null,
        conjugationForm: null,
        grammarHints: [],
        estimatedJlpt: null,
      },
    ]);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.plain-token') as HTMLButtonElement).click();
    expect(revealHistory.events()).toEqual([]);
    expect(localStorage.getItem('kotobaboy.study.reveal-history.v1')).toBeNull();
  });
});

describe('gamepad mapping', () => {
  const gamepad = (pressed: number[], axes = [0, 0]) => ({
    buttons: Array.from(
      { length: 16 },
      (_, index) => ({ pressed: pressed.includes(index) }) as GamepadButton,
    ),
    axes,
  });

  it('maps standard face, menu, and directional buttons to GB controls', () => {
    expect(mapGamepadToKeys(gamepad([0, 1, 8, 9, 12, 13, 14, 15]), 'gb')).toBe(0xff);
  });

  it('maps GBA shoulder buttons and ignores them on GB', () => {
    const pad = gamepad([4, 5]);
    expect(mapGamepadToKeys(pad, 'gb')).toBe(0);
    expect(mapGamepadToKeys(pad, 'gba')).toBe((1 << 8) | (1 << 9));
  });

  it('maps analog axes with a half-range dead zone', () => {
    expect(mapGamepadToKeys(gamepad([], [-0.6, 0.7]), 'gbc')).toBe((1 << 5) | (1 << 7));
    expect(mapGamepadToKeys(gamepad([], [0.4, -0.4]), 'gbc')).toBe(0);
  });

  it('releases gamepad state after the app loses focus', () => {
    expect(combineInputMasks(1 << 0, (1 << 7) | (1 << 8), false)).toBe(1 << 0);
    expect(combineInputMasks(1 << 0, 1 << 8, true)).toBe((1 << 0) | (1 << 8));
  });
});

describe('keyboard remapping', () => {
  it('swaps a key already assigned to another action', () => {
    const bindings = rebindGameKey(DEFAULT_GAME_KEY_BINDINGS, 'a', 'ArrowUp');
    expect(bindings.a).toBe('ArrowUp');
    expect(bindings.up).toBe('KeyZ');
    expect(bindings.b).toBe('KeyX');
  });

  it('keeps default bindings unique', () => {
    expect(new Set(Object.values(DEFAULT_GAME_KEY_BINDINGS)).size).toBe(10);
  });
});

describe('gamepad remapping', () => {
  it('maps a custom button and swaps conflicting button assignments', () => {
    const custom = rebindGamepadButton(DEFAULT_GAMEPAD_BUTTON_BINDINGS, 'a', 1);
    expect(custom.a).toBe(1);
    expect(custom.b).toBe(0);
    const pad = {
      buttons: Array.from(
        { length: 16 },
        (_, index) => ({ pressed: index === 0 }) as GamepadButton,
      ),
      axes: [0, 0],
    };
    expect(mapGamepadToKeys(pad, 'gb', custom)).toBe(1 << 1);
  });
});

describe('PCM packet parsing', () => {
  it('reads the source rate and interleaved stereo frames', () => {
    const bytes = new ArrayBuffer(12);
    const view = new DataView(bytes);
    view.setUint32(0, 96_000, true);
    view.setInt16(4, 123, true);
    view.setInt16(6, -456, true);
    view.setInt16(8, 789, true);
    view.setInt16(10, -12, true);
    const packet = parsePcmPacket(bytes);
    expect(packet?.sampleRate).toBe(96_000);
    expect(packet?.frameCount).toBe(2);
    expect(packet?.view.getInt16(packet.dataOffset, true)).toBe(123);
    expect(packet?.view.getInt16(packet.dataOffset + 2, true)).toBe(-456);
  });

  it('rejects truncated headers, unsupported rates, and incomplete stereo frames', () => {
    expect(parsePcmPacket(new ArrayBuffer(3))).toBeNull();
    const badRate = new ArrayBuffer(8);
    new DataView(badRate).setUint32(0, 4_410, true);
    expect(parsePcmPacket(badRate)).toBeNull();
    const partial = new ArrayBuffer(6);
    new DataView(partial).setUint32(0, 96_000, true);
    expect(parsePcmPacket(partial)).toBeNull();
  });
});
