import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type {
  DictionaryWord,
  JapaneseTokenSummary,
  KanjiInfo,
  TranslationResult,
} from './models/japanese-analysis.model';
import { KnowledgeMapService, type KnowledgeEstimate } from '../knowledge-map/public-api';
import type { RomIdentity } from '../../shared/models/game.model';
import { PreferencesService } from '../../core/services/preferences.service';
import type { AssistanceMode } from '../../shared/models/preferences.model';
import { KbBadgeComponent, type KbBadgeTone } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import type { MixerPreferences, ShadowingSession, TtsRequest } from './models/japanese-audio.model';
import { JapaneseTtsService } from './services/japanese-tts.service';
import { AssistanceRevealService } from './services/assistance-reveal.service';
import type {
  AssistanceRevealKind,
  AssistanceRevealReason,
} from './models/assistance-reveal.model';
import { isKanaReading } from './utils/japanese-audio.util';
import { createAssistanceLearningEvidence } from './utils/assistance-learning-evidence.util';
import { assistanceKeyboardAction } from './utils/assistance-keyboard.util';
import { ScopedAssistancePreferencesService } from './services/scoped-assistance-preferences.service';
import type { AssistancePreferenceScope } from './models/scoped-assistance.model';
import { sentenceTokenIndexes } from './utils/sentence-token-range.util';
import { needsAdaptiveFurigana } from './utils/adaptive-furigana.util';
import {
  isAssistanceMode,
  isJlptTarget,
  shouldAutoRevealReading,
  tokenMatchesAssistanceMode,
} from './utils/assistance-mode.util';

type PosCategory = 'noun' | 'verb' | 'adj' | 'particle' | 'adverb' | 'other';

export function classifyPartOfSpeech(pos: string | null): PosCategory {
  if (!pos) return 'other';
  if (pos.includes('名詞')) return 'noun';
  if (pos.includes('動詞') && !pos.includes('助動詞')) return 'verb';
  if (pos.includes('形容詞')) return 'adj';
  if (pos.includes('助詞')) return 'particle';
  if (pos.includes('副詞')) return 'adverb';
  return 'other';
}

export function posLabelPtBr(pos: string | null): string {
  switch (classifyPartOfSpeech(pos)) {
    case 'noun':
      return 'Substantivo';
    case 'verb':
      return 'Verbo';
    case 'adj':
      return 'Adjetivo';
    case 'particle':
      return 'Partícula';
    case 'adverb':
      return 'Advérbio';
    default:
      return pos || 'Outro';
  }
}

export function jlptBadgeTone(jlpt: string | null): KbBadgeTone {
  const normalized = jlpt?.toUpperCase();
  if (normalized === 'N5') return 'n5';
  if (normalized === 'N4') return 'n4';
  if (normalized === 'N3') return 'n3';
  if (normalized === 'N2') return 'n2';
  if (normalized === 'N1') return 'n1';
  return 'neutral';
}

export function hasKanji(text: string): boolean {
  return /\p{Script=Han}/u.test(text);
}

@Component({
  selector: 'kb-japanese-learning-panel',
  imports: [KbIconComponent, KbBadgeComponent, KbEmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './japanese-learning-panel.component.html',
  styleUrl: './japanese-learning-panel.component.scss',
})
export class JapaneseLearningPanelComponent implements OnDestroy {
  protected readonly prefs = inject(PreferencesService);
  protected readonly japaneseTts = inject(JapaneseTtsService);
  protected readonly revealHistory = inject(AssistanceRevealService);
  protected readonly scopedAssistance = inject(ScopedAssistancePreferencesService);
  protected readonly knowledgeMap = inject(KnowledgeMapService);
  protected readonly assistanceMode = computed(() =>
    this.scopedAssistance.modeFor(
      this.knowledgeMap.activeProfileId(),
      this.rom()?.sha256 ?? '',
      this.prefs.assistanceMode(),
    ),
  );
  protected readonly jlptTarget = computed(() =>
    this.scopedAssistance.jlptTargetFor(
      this.knowledgeMap.activeProfileId(),
      this.rom()?.sha256 ?? '',
      this.prefs.jlptTarget(),
    ),
  );
  protected readonly modeFilteredTokens = computed(() =>
    this.tokens()
      .map((token, index) => ({ token, index }))
      .filter(({ token }) =>
        tokenMatchesAssistanceMode(token, this.assistanceMode(), this.jlptTarget()),
      ),
  );
  protected readonly revealCount = computed(() => this.revealHistory.events().length);
  protected readonly knowledgeEstimates = signal<KnowledgeEstimate[]>([]);
  protected readonly knowledgeEstimateProfileId = signal<string | null>(null);

  readonly rom = input<RomIdentity | null>(null);
  readonly captureId = input<string | null>(null);
  readonly dialogId = input<number | null>(null);
  readonly ocrText = input<string | null>(null);
  readonly ocrRevision = input<string>('');
  readonly dialogSaving = input<boolean>(false);
  readonly tokens = input<JapaneseTokenSummary[]>([]);
  readonly dictionaryResults = input<DictionaryWord[]>([]);
  readonly dictionaryRelease = input<string | null>(null);
  readonly kanjiInfo = input<KanjiInfo | null>(null);
  readonly savedVocabulary = input<Record<string, boolean>>({});
  readonly translationModels = input<string[]>([]);
  readonly selectedTranslationModel = input<string>('');
  readonly translationOptIn = input<boolean>(false);
  readonly translationContextOptIn = input<boolean>(false);
  readonly translationGlossaryOptIn = input<boolean>(false);
  readonly translationStoryContextOptIn = input<boolean>(false);
  readonly translationBusy = input<boolean>(false);
  readonly translation = input<TranslationResult | null>(null);

  readonly textChanged = output<Event>();
  readonly analyzeRequested = output<void>();
  readonly saveDialogRequested = output<void>();
  readonly lookupWordRequested = output<string>();
  readonly lookupKanjiRequested = output<string>();
  readonly saveVocabularyRequested = output<JapaneseTokenSummary>();
  readonly loadModelsRequested = output<void>();
  readonly translationOptInChanged = output<Event>();
  readonly translationContextOptInChanged = output<Event>();
  readonly translationGlossaryOptInChanged = output<Event>();
  readonly translationStoryContextOptInChanged = output<Event>();
  readonly modelSelected = output<Event>();
  readonly translateRequested = output<void>();
  readonly cancelTranslationRequested = output<void>();
  readonly speechPlaybackChanged = output<boolean>();
  readonly mixerPreferencesChanged = output<void>();

  protected readonly editing = signal(false);
  protected readonly studyPaused = signal(false);
  protected readonly copied = signal(false);
  protected readonly selectedTokenIndex = signal<number | null>(null);
  protected readonly hiddenTokenIndexes = signal<ReadonlySet<number>>(new Set());
  protected readonly sentenceRevealedIndexes = signal<ReadonlySet<number>>(new Set());
  protected readonly readingOverride = signal('');
  protected readonly selectedVoiceId = signal('');
  protected readonly speechRate = signal(1);
  protected readonly repeatCount = signal(1);
  protected readonly speechError = signal('');
  protected readonly challengeText = signal('');
  protected readonly challengeHidden = signal(false);
  protected readonly microphoneOptIn = signal(false);
  protected readonly shadowing = signal<ShadowingSession | null>(null);
  protected readonly recordingShadowing = signal(false);
  protected readonly mixer = this.japaneseTts.mixerPreferences;
  protected readonly selectedSpeechText = computed(
    () => this.selectedToken()?.surface ?? this.ocrText()?.trim() ?? '',
  );
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: BlobPart[] = [];
  private shadowingUrl: string | null = null;
  private recordingStartedAt = 0;
  private recordingLimitTimer: ReturnType<typeof setTimeout> | null = null;
  private previousStudyContextKey: string | null = null;
  private knowledgeEstimateRequestId = 0;

  constructor() {
    this.japaneseTts.refreshVoices();
    this.restoreScopedAssistanceLevel(
      this.knowledgeMap.activeProfileId(),
      this.rom()?.sha256 ?? '',
    );
    effect(() => {
      const captureId = this.captureId();
      const profileId = this.knowledgeMap.activeProfileId();
      const gameSha256 = this.rom()?.sha256 ?? '';
      const contextKey = `${profileId}:${gameSha256}:${captureId ?? ''}`;
      if (contextKey === this.previousStudyContextKey) return;
      this.previousStudyContextKey = contextKey;
      this.selectedTokenIndex.set(null);
      this.hiddenTokenIndexes.set(new Set());
      this.sentenceRevealedIndexes.set(new Set());
      this.readingOverride.set('');
    });
    effect(() => {
      const index = this.selectedTokenIndex();
      const token = index === null ? undefined : this.tokens()[index];
      if (token && !tokenMatchesAssistanceMode(token, this.assistanceMode(), this.jlptTarget())) {
        this.selectedTokenIndex.set(null);
        this.readingOverride.set('');
      }
    });
    effect(() => {
      const preferences = this.scopedAssistance.preferences();
      const profileId = this.knowledgeMap.activeProfileId();
      const gameSha256 = this.rom()?.sha256 ?? '';
      this.restoreScopedAssistanceLevel(profileId, gameSha256, preferences);
    });
    effect(() => {
      const enabled = this.prefs.adaptiveFurigana();
      const profileId = this.knowledgeMap.activeProfileId();
      const requestId = ++this.knowledgeEstimateRequestId;
      this.knowledgeEstimateProfileId.set(null);
      this.knowledgeEstimates.set([]);
      if (!enabled || !profileId) return;
      void this.knowledgeMap
        .estimates(profileId)
        .then((estimates) => {
          if (requestId !== this.knowledgeEstimateRequestId) return;
          this.knowledgeEstimateProfileId.set(profileId);
          this.knowledgeEstimates.set(estimates);
        })
        .catch(() => {
          if (requestId === this.knowledgeEstimateRequestId) {
            this.knowledgeEstimateProfileId.set(profileId);
          }
        });
    });
  }

  private restoreScopedAssistanceLevel(
    profileId: string,
    gameSha256: string,
    preferences = this.scopedAssistance.preferences(),
  ): void {
    const level = this.scopedAssistance.levelFor(
      profileId,
      gameSha256,
      this.prefs.baseAssistanceLevel(),
      preferences,
    );
    this.prefs.applyAssistanceLevel(level);
  }

  ngOnDestroy(): void {
    this.japaneseTts.cancel();
    this.knowledgeEstimateRequestId += 1;
    if (this.recordingLimitTimer) clearTimeout(this.recordingLimitTimer);
    if (this.mediaRecorder?.state === 'recording') this.mediaRecorder.stop();
    this.stopMediaTracks();
    this.releaseShadowingUrl();
  }

  protected readonly selectedToken = computed(() => {
    const idx = this.selectedTokenIndex();
    const list = this.tokens();
    if (idx === null || idx < 0 || idx >= list.length) return null;
    const token = list[idx];
    return token && tokenMatchesAssistanceMode(token, this.assistanceMode(), this.jlptTarget())
      ? token
      : null;
  });
  protected readonly selectedSentenceIndexes = computed(() =>
    sentenceTokenIndexes(this.tokens(), this.selectedTokenIndex() ?? -1),
  );
  protected readonly selectedSentenceHasReadings = computed(() =>
    this.selectedSentenceIndexes().some((index) => {
      const token = this.tokens()[index];
      return !!token?.reading && hasKanji(token.surface);
    }),
  );

  protected classifyPos = classifyPartOfSpeech;
  protected posLabel = posLabelPtBr;
  protected jlptTone = jlptBadgeTone;
  protected hasKanji = hasKanji;

  protected setAssistanceLevel(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const previous = this.prefs.assistanceLevel();
    let level: 0 | 1 | 2 | 3 | 4;
    switch (value) {
      case '0':
        level = 0;
        break;
      case '1':
        level = 1;
        break;
      case '2':
        level = 2;
        break;
      case '3':
        level = 3;
        break;
      case '4':
        level = 4;
        break;
      default:
        return;
    }
    const scope = this.scopedAssistance.preferences().scope;
    if (scope === 'device') this.prefs.setAssistanceLevel(level);
    else if (
      this.scopedAssistance.saveLevel(
        this.knowledgeMap.activeProfileId(),
        this.rom()?.sha256 ?? '',
        level,
        {
          level: previous,
          mode: this.assistanceMode(),
          jlptTarget: this.jlptTarget(),
        },
      )
    )
      this.prefs.applyAssistanceLevel(level);
    this.recordLevelReveal(level, previous);
  }

  protected setAssistanceScope(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const scope: AssistancePreferenceScope =
      value === 'profile' || value === 'game' ? value : 'device';
    this.scopedAssistance.setScope(scope);
  }

  protected setAssistanceMode(event: Event): void {
    const mode = (event.target as HTMLSelectElement).value;
    if (!isAssistanceMode(mode)) return;
    const wasImmersed = this.immersionActive();
    const profileId = this.knowledgeMap.activeProfileId();
    const gameSha256 = this.rom()?.sha256 ?? '';
    if (this.scopedAssistance.preferences().scope === 'device') {
      this.prefs.setAssistanceMode(mode);
    } else {
      if (
        !this.scopedAssistance.saveMode(profileId, gameSha256, mode, {
          level: this.prefs.assistanceLevel(),
          mode: this.assistanceMode(),
          jlptTarget: this.jlptTarget(),
        })
      )
        return;
    }
    if (wasImmersed && mode !== 'immersion' && !this.prefs.immersionMode()) {
      this.recordReveal('translation', 'whole-dialogue', 'immersion-toggle');
    }
  }

  protected setJlptTarget(event: Event): void {
    const target = (event.target as HTMLSelectElement).value;
    if (!isJlptTarget(target)) return;
    const profileId = this.knowledgeMap.activeProfileId();
    const gameSha256 = this.rom()?.sha256 ?? '';
    if (this.scopedAssistance.preferences().scope === 'device') {
      this.prefs.setJlptTarget(target);
    } else {
      this.scopedAssistance.saveJlptTarget(profileId, gameSha256, target, {
        level: this.prefs.assistanceLevel(),
        mode: this.assistanceMode(),
        jlptTarget: this.jlptTarget(),
      });
    }
  }

  protected immersionActive(): boolean {
    return this.prefs.immersionMode() || this.assistanceMode() === 'immersion';
  }

  protected canSaveScopedAssistance(): boolean {
    const scope = this.scopedAssistance.preferences().scope;
    if (scope === 'device') return true;
    if (!this.knowledgeMap.activeProfileId()) return false;
    return scope === 'profile' || !!this.rom()?.sha256;
  }

  protected toggleStudyPause(): void {
    const paused = !this.studyPaused();
    if (paused) {
      this.japaneseTts.cancel();
      this.speechPlaybackChanged.emit(false);
      if (this.recordingShadowing()) this.stopShadowingRecording();
      if (this.translationBusy()) this.cancelTranslationRequested.emit();
    }
    this.studyPaused.set(paused);
  }

  @HostListener('keydown', ['$event'])
  protected handleStudyShortcut(event: KeyboardEvent): void {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
    ) {
      return;
    }
    const action = assistanceKeyboardAction(event);
    if (!action || !this.tokens().length) return;
    event.preventDefault();
    event.stopPropagation();
    const currentIndex = this.selectedTokenIndex();
    const direction = action === 'previous-token' ? -1 : 1;
    const nextIndex =
      currentIndex === null
        ? action === 'previous-token'
          ? this.tokens().length - 1
          : 0
        : Math.max(0, Math.min(this.tokens().length - 1, currentIndex + direction));
    if (nextIndex === currentIndex) return;
    const token = this.tokens()[nextIndex];
    if (token) this.selectToken(nextIndex, token);
  }

  protected selectToken(index: number, token: JapaneseTokenSummary): void {
    const wasSelected = this.selectedTokenIndex() === index;
    const canReveal =
      this.prefs.assistanceLevel() >= 1 && this.prefs.showFurigana() && !!token.reading;
    const readingWasVisible = canReveal && this.isTokenReadingVisible(index, token);
    if (wasSelected) {
      this.selectedTokenIndex.set(null);
      this.readingOverride.set('');
    } else {
      this.selectedTokenIndex.set(index);
      this.readingOverride.set(token.reading ?? '');
    }
    const hidden = new Set(this.hiddenTokenIndexes());
    if (canReveal) {
      if (readingWasVisible) {
        hidden.add(index);
      } else {
        hidden.delete(index);
        this.recordReveal('furigana', `token-${index}`, 'token-selection', token);
      }
      this.hiddenTokenIndexes.set(hidden);
    }
    if (this.selectedTokenIndex() === index)
      this.lookupWordRequested.emit(token.lemma || token.surface);
  }

  protected isTokenReadingVisible(index: number, token: JapaneseTokenSummary): boolean {
    if (!token.reading || !this.prefs.showFurigana() || this.prefs.assistanceLevel() < 1)
      return false;
    if (this.hiddenTokenIndexes().has(index)) return false;
    const explicitlyRevealed =
      this.selectedTokenIndex() === index || this.sentenceRevealedIndexes().has(index);
    if (explicitlyRevealed) return true;
    const profileId = this.knowledgeMap.activeProfileId();
    const canUseEstimate =
      this.assistanceMode() === 'assisted' &&
      this.prefs.adaptiveFurigana() &&
      !!profileId &&
      this.knowledgeEstimateProfileId() === profileId;
    const adaptiveNeed = canUseEstimate
      ? needsAdaptiveFurigana(token, this.knowledgeEstimates())
      : null;
    return shouldAutoRevealReading(
      this.assistanceMode(),
      this.prefs.assistanceLevel(),
      this.jlptTarget(),
      token,
      canUseEstimate,
      adaptiveNeed,
    );
  }

  protected selectedSentenceReadingsVisible(): boolean {
    const readableTokens = this.selectedSentenceIndexes()
      .map((index) => ({ index, token: this.tokens()[index] }))
      .filter(
        (item): item is { index: number; token: JapaneseTokenSummary } =>
          !!item.token?.reading && hasKanji(item.token.surface),
      );
    return (
      readableTokens.length > 0 &&
      readableTokens.every(({ index, token }) => this.isTokenReadingVisible(index, token))
    );
  }

  protected toggleSelectedSentenceReadings(): void {
    const indexes = this.selectedSentenceIndexes().filter((index) => {
      const token = this.tokens()[index];
      return !!token?.reading && hasKanji(token.surface);
    });
    if (!indexes.length) return;
    const hidden = new Set(this.hiddenTokenIndexes());
    const sentenceRevealed = new Set(this.sentenceRevealedIndexes());
    const shouldReveal = indexes.some((index) => {
      const token = this.tokens()[index];
      return hidden.has(index) || (!!token && !this.isTokenReadingVisible(index, token));
    });
    for (const index of indexes) {
      if (shouldReveal) {
        hidden.delete(index);
        sentenceRevealed.add(index);
        const token = this.tokens()[index];
        if (token) this.recordReveal('furigana', `token-${index}`, 'sentence-selection', token);
      } else {
        hidden.add(index);
        sentenceRevealed.delete(index);
      }
    }
    this.hiddenTokenIndexes.set(hidden);
    this.sentenceRevealedIndexes.set(sentenceRevealed);
  }

  protected setReadingOverride(event: Event): void {
    this.readingOverride.set((event.target as HTMLInputElement).value);
  }

  protected setVoice(event: Event): void {
    this.selectedVoiceId.set((event.target as HTMLSelectElement).value);
  }

  protected setSpeechRate(event: Event): void {
    this.speechRate.set(Number((event.target as HTMLSelectElement).value) === 0.7 ? 0.7 : 1);
  }

  protected setRepeatCount(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    this.repeatCount.set(value === 2 || value === 3 ? value : 1);
  }

  protected setTtsVolume(event: Event): void {
    this.updateMixer({
      ...this.mixer(),
      ttsVolume: Number((event.target as HTMLInputElement).value),
    });
  }

  protected setDuckGame(event: Event): void {
    this.updateMixer({ ...this.mixer(), duckGame: (event.target as HTMLInputElement).checked });
  }

  protected setMicrophoneOptIn(event: Event): void {
    this.microphoneOptIn.set((event.target as HTMLInputElement).checked);
  }

  protected setDuckRatio(event: Event): void {
    this.updateMixer({
      ...this.mixer(),
      duckRatio: Number((event.target as HTMLInputElement).value),
    });
  }

  protected async speakSelected(): Promise<void> {
    const surface = this.selectedSpeechText();
    const tokenReading = this.selectedToken()?.reading ?? '';
    const reading = this.readingOverride().trim() || tokenReading.trim();
    if (reading && !isKanaReading(reading)) {
      this.speechError.set('A leitura alternativa deve conter somente hiragana ou katakana.');
      return;
    }
    await this.playSpeech(reading || surface);
  }

  protected setChallengeText(event: Event): void {
    this.challengeText.set((event.target as HTMLTextAreaElement).value);
    this.challengeHidden.set(false);
  }

  protected async playListeningChallenge(): Promise<void> {
    const text = this.challengeText().trim();
    if (!text) {
      this.speechError.set('Digite uma frase para o desafio de escuta.');
      return;
    }
    this.challengeHidden.set(true);
    await this.playSpeech(text);
  }

  protected revealChallenge(): void {
    if (this.challengeHidden()) {
      this.recordReveal('listening-answer', 'listening-challenge', 'challenge-answer');
    }
    this.challengeHidden.set(false);
  }

  protected setRevealHistoryOptIn(event: Event): void {
    this.prefs.setRevealHistoryOptIn((event.target as HTMLInputElement).checked);
  }

  protected setRevealKnowledgeMapOptIn(event: Event): void {
    this.prefs.setRevealKnowledgeMapOptIn((event.target as HTMLInputElement).checked);
  }

  protected setAdaptiveFurigana(event: Event): void {
    this.prefs.setAdaptiveFurigana((event.target as HTMLInputElement).checked);
  }

  protected clearRevealHistory(): void {
    if (!window.confirm('Apagar o histórico local de revelações deste dispositivo?')) return;
    this.revealHistory.clear();
  }

  protected setJapaneseFontScale(event: Event): void {
    this.prefs.setJpFontScale(Number((event.target as HTMLInputElement).value));
  }

  private recordLevelReveal(level: number, previous: number): void {
    if (level <= previous) return;
    const hasAvailableContent =
      (level === 1 && this.tokens().some((token) => token.reading)) ||
      (level === 2 && this.tokens().length > 0) ||
      (level === 3 && this.tokens().some((token) => token.grammarHints.length > 0)) ||
      (level === 4 && this.translation() !== null);
    if (!hasAvailableContent) return;
    const kind: AssistanceRevealKind =
      level === 1
        ? 'furigana'
        : level === 2
          ? 'vocabulary'
          : level === 3
            ? 'grammar'
            : 'translation';
    this.recordReveal(kind, `level-${level}`, 'level-change');
  }

  private recordReveal(
    kind: AssistanceRevealKind,
    targetKey: string,
    reason: AssistanceRevealReason,
    token?: JapaneseTokenSummary,
  ): void {
    const captureId = this.captureId();
    if (!captureId) return;
    if (this.prefs.revealHistoryOptIn()) {
      this.revealHistory.record(captureId, kind, targetKey, this.prefs.assistanceLevel(), reason);
    }
    const profileId = this.knowledgeMap.activeProfileId();
    if (
      !this.prefs.revealKnowledgeMapOptIn() ||
      kind !== 'furigana' ||
      !token ||
      !profileId ||
      !this.rom()
    ) {
      return;
    }
    const evidence = createAssistanceLearningEvidence({
      profileId,
      captureId,
      targetKey,
      gameSha256: this.rom()?.sha256 ?? '',
      dialogId: this.dialogId(),
      occurredAt: Math.floor(Date.now() / 1000),
      token,
    });
    if (!evidence) return;
    void this.knowledgeMap.record(evidence).catch(() => {
      // Reveal tracking is best-effort; it must not interrupt emulation or study UI.
    });
  }

  protected cancelSpeech(): void {
    this.japaneseTts.cancel();
  }

  protected async startShadowingRecording(): Promise<void> {
    if (!this.microphoneOptIn()) {
      this.speechError.set('Ative o consentimento para usar o microfone nesta gravação local.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.speechError.set('Gravação de microfone indisponível neste sistema.');
      return;
    }
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.recordedChunks = [];
      this.mediaRecorder = new MediaRecorder(this.mediaStream);
      this.recordingStartedAt = Date.now();
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size) this.recordedChunks.push(event.data);
      };
      this.mediaRecorder.onstop = () => this.finishShadowingRecording();
      this.mediaRecorder.start();
      this.recordingShadowing.set(true);
      this.recordingLimitTimer = setTimeout(() => this.stopShadowingRecording(), 60_000);
      this.speechError.set('');
    } catch (error) {
      this.stopMediaTracks();
      this.speechError.set(
        error instanceof Error ? error.message : 'Permissão de microfone negada ou indisponível.',
      );
    }
  }

  protected stopShadowingRecording(): void {
    if (this.recordingLimitTimer) clearTimeout(this.recordingLimitTimer);
    this.recordingLimitTimer = null;
    if (this.mediaRecorder?.state === 'recording') this.mediaRecorder.stop();
    this.recordingShadowing.set(false);
    this.stopMediaTracks();
  }

  protected async playShadowingRecording(): Promise<void> {
    if (!this.shadowingUrl) return;
    try {
      await new Audio(this.shadowingUrl).play();
    } catch (error) {
      this.speechError.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected deleteShadowingRecording(): void {
    this.releaseShadowingUrl();
    this.shadowing.set(null);
  }

  private async playSpeech(text: string): Promise<void> {
    if (!text.trim()) {
      this.speechError.set('Não há texto para reproduzir.');
      return;
    }
    const request: TtsRequest = {
      text,
      voiceId: this.selectedVoiceId() || this.japaneseTts.voices()[0]?.id || '',
      rate: this.speechRate(),
      volume: this.mixer().ttsVolume,
      repeatCount: this.repeatCount(),
      repeatDelayMs: 550,
    };
    this.speechError.set('');
    this.speechPlaybackChanged.emit(true);
    try {
      await this.japaneseTts.speak(request);
    } catch (error) {
      this.speechError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.speechPlaybackChanged.emit(false);
    }
  }

  private updateMixer(preferences: MixerPreferences): void {
    this.japaneseTts.setMixerPreferences(preferences);
    this.mixerPreferencesChanged.emit();
  }

  private finishShadowingRecording(): void {
    if (this.recordingLimitTimer) clearTimeout(this.recordingLimitTimer);
    this.recordingLimitTimer = null;
    this.recordingShadowing.set(false);
    const blob = new Blob(this.recordedChunks, {
      type: this.mediaRecorder?.mimeType || 'audio/webm',
    });
    this.recordedChunks = [];
    if (blob.size) {
      this.releaseShadowingUrl();
      this.shadowingUrl = URL.createObjectURL(blob);
      this.shadowing.set({
        mimeType: blob.type,
        durationMs: Math.max(0, Date.now() - this.recordingStartedAt),
        recordedAt: new Date().toISOString(),
      });
    }
    this.stopMediaTracks();
  }

  private stopMediaTracks(): void {
    this.mediaStream?.getTracks().forEach((track) => track.stop());
    this.mediaStream = null;
  }

  private releaseShadowingUrl(): void {
    if (this.shadowingUrl) URL.revokeObjectURL(this.shadowingUrl);
    this.shadowingUrl = null;
  }

  protected toggleImmersion(): void {
    if (this.assistanceMode() === 'immersion') {
      this.setAssistanceModeValue('study');
      return;
    }
    if (this.prefs.immersionMode()) {
      this.recordReveal('translation', 'whole-dialogue', 'immersion-toggle');
    }
    this.prefs.setImmersionMode(!this.prefs.immersionMode());
  }

  protected setImmersionMode(enabled: boolean): void {
    const wasImmersed = this.immersionActive();
    if (wasImmersed && !enabled)
      this.recordReveal('translation', 'whole-dialogue', 'immersion-toggle');
    this.prefs.setImmersionMode(enabled);
  }

  private setAssistanceModeValue(mode: AssistanceMode): void {
    const wasImmersed = this.immersionActive();
    const profileId = this.knowledgeMap.activeProfileId();
    const gameSha256 = this.rom()?.sha256 ?? '';
    if (this.scopedAssistance.preferences().scope === 'device') {
      this.prefs.setAssistanceMode(mode);
    } else {
      this.scopedAssistance.saveMode(profileId, gameSha256, mode, {
        level: this.prefs.assistanceLevel(),
        mode: this.assistanceMode(),
        jlptTarget: this.jlptTarget(),
      });
    }
    if (wasImmersed && mode !== 'immersion' && !this.prefs.immersionMode()) {
      this.recordReveal('translation', 'whole-dialogue', 'immersion-toggle');
    }
  }
  protected formatKanjiReadings(readings: Array<{ value: string }>): string {
    return readings.map((r) => r.value).join(' / ');
  }

  protected formatKanjiMeanings(meanings: Array<{ lang?: string; value: string }>): string {
    return meanings.map((m) => `${m.lang || 'en'}: ${m.value}`).join(' · ');
  }

  protected async copyText(): Promise<void> {
    const text = this.ocrText();
    if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1400);
    } catch {
      /* Clipboard write may be denied in restricted environments. */
    }
  }
}
