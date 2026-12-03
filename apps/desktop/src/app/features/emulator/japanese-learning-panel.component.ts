import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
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
import type { RomIdentity } from '../../shared/models/game.model';
import { PreferencesService } from '../../core/services/preferences.service';
import { KbBadgeComponent, type KbBadgeTone } from '../../shared/ui/badge/kb-badge.component';
import { KbEmptyStateComponent } from '../../shared/ui/empty-state/kb-empty-state.component';
import { KbIconComponent } from '../../shared/ui/icon/kb-icon.component';
import type { MixerPreferences, ShadowingSession, TtsRequest } from './models/japanese-audio.model';
import { JapaneseTtsService } from './services/japanese-tts.service';
import { isKanaReading } from './utils/japanese-audio.util';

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

  readonly rom = input<RomIdentity | null>(null);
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
  protected readonly copied = signal(false);
  protected readonly selectedTokenIndex = signal<number | null>(null);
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

  constructor() {
    this.japaneseTts.refreshVoices();
  }

  ngOnDestroy(): void {
    this.japaneseTts.cancel();
    if (this.recordingLimitTimer) clearTimeout(this.recordingLimitTimer);
    if (this.mediaRecorder?.state === 'recording') this.mediaRecorder.stop();
    this.stopMediaTracks();
    this.releaseShadowingUrl();
  }

  protected readonly selectedToken = computed(() => {
    const idx = this.selectedTokenIndex();
    const list = this.tokens();
    if (idx === null || idx < 0 || idx >= list.length) return null;
    return list[idx] ?? null;
  });

  protected classifyPos = classifyPartOfSpeech;
  protected posLabel = posLabelPtBr;
  protected jlptTone = jlptBadgeTone;
  protected hasKanji = hasKanji;

  protected setAssistanceLevel(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    switch (value) {
      case '0':
        this.prefs.setAssistanceLevel(0);
        break;
      case '1':
        this.prefs.setAssistanceLevel(1);
        break;
      case '2':
        this.prefs.setAssistanceLevel(2);
        break;
      case '3':
        this.prefs.setAssistanceLevel(3);
        break;
      case '4':
        this.prefs.setAssistanceLevel(4);
        break;
    }
  }

  protected selectToken(index: number, token: JapaneseTokenSummary): void {
    this.selectedTokenIndex.set(index);
    this.readingOverride.set(token.reading ?? '');
    this.lookupWordRequested.emit(token.lemma || token.surface);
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
    this.challengeHidden.set(false);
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
    this.prefs.setImmersionMode(!this.prefs.immersionMode());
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
