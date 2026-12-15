import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import type {
  StudyCard,
  StudyCardType,
  StudyCorrectedSource,
  StudyAttempt,
  StudyExerciseInstance,
  StudyExerciseToken,
  StudyGlossaryEntry,
  StudyGrade,
} from './models/study-card.model';
import type { StudyProfile } from './models/study-profile.model';
import { StudyService } from './services/study.service';
import { JapaneseTtsService } from '../emulator/public-api';
import {
  createStudyCardExport,
  parseMobileBackupForDesktopMerge,
  parseStudyCardImport,
  studyCardsAnkiTsv,
  studyCardsCsv,
} from './utils/study-export.util';
import { createStudyAttemptExport } from './utils/study-attempt-export.util';
import { activeStudyCards } from './utils/study-card-state.util';
import {
  createClozeExercise,
  createListeningExercise,
  createKanjiReadingExercise,
  createSentenceBuilderExercise,
  createVocabularyMeaningExercise,
  evaluateExactClozeAnswer,
  isClozeCandidate,
  isKanjiReadingCandidate,
  vocabularyGlossaryEntry,
} from './utils/study-exercise.util';

@Component({
  selector: 'app-study-page',
  templateUrl: './study.page.html',
  styleUrl: './study.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudyPage implements OnInit, OnDestroy {
  private readonly study = inject(StudyService);
  private readonly tts = inject(JapaneseTtsService);
  protected readonly ttsVoices = this.tts.voices;
  protected readonly ttsPlayback = this.tts.playback;
  protected readonly profiles = signal<StudyProfile[]>([]);
  protected readonly selectedProfileId = signal('');
  protected readonly cards = signal<StudyCard[]>([]);
  protected readonly allCards = signal<StudyCard[]>([]);
  protected readonly activeCards = computed(() => activeStudyCards(this.allCards()));
  protected readonly correctedSources = signal<StudyCorrectedSource[]>([]);
  protected readonly exerciseAttempts = signal<StudyAttempt[]>([]);
  protected readonly selectedSourceId = signal('');
  protected readonly analyzedTokens = signal<StudyExerciseToken[]>([]);
  protected readonly glossaryEntries = signal<StudyGlossaryEntry[]>([]);
  protected readonly exerciseType = signal<
    'cloze' | 'reading' | 'listening' | 'vocabulary' | 'sentence-builder'
  >('cloze');
  protected readonly selectedTargetStart = signal('');
  protected readonly currentExercise = signal<StudyExerciseInstance | null>(null);
  protected readonly builderOrder = signal<string[]>([]);
  protected readonly orderedBuilderPieces = computed(() => {
    const pieces = this.currentExercise()?.builderPieces ?? [];
    const piecesById = new Map(pieces.map((piece) => [piece.id, piece]));
    return this.builderOrder().flatMap((id) => {
      const piece = piecesById.get(id);
      return piece ? [piece] : [];
    });
  });
  protected readonly exerciseAnswer = signal('');
  protected readonly exerciseRevealed = signal(false);
  protected readonly exerciseFeedback = signal<'not-checked' | 'empty' | 'correct' | 'incorrect'>(
    'not-checked',
  );
  protected readonly exerciseAttemptSaved = signal(false);
  private exerciseAttemptId: string | null = null;
  protected readonly sourceLoading = signal(false);
  protected readonly sourceGameSha256 = signal<string | null>(null);
  protected readonly sourceDialogId = signal<number | null>(null);
  protected readonly currentIndex = signal(0);
  protected readonly revealed = signal(false);
  protected readonly draftAnswer = signal('');
  protected readonly front = signal('');
  protected readonly back = signal('');
  protected readonly sourceText = signal('');
  protected readonly includeSourceTextInExport = signal(false);
  protected readonly includeAttemptSourceDataInExport = signal(false);
  protected readonly cardType = signal<StudyCardType>('phrase');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly savedMessage = signal('');
  protected readonly currentCard = computed(() => this.cards()[this.currentIndex()] ?? null);
  protected readonly remaining = computed(() =>
    Math.max(0, this.cards().length - this.currentIndex()),
  );
  protected readonly candidateTokens = computed(() => {
    const type = this.exerciseType();
    if (type === 'reading' || type === 'listening') {
      return this.analyzedTokens().filter(isKanjiReadingCandidate);
    }
    if (type === 'vocabulary') {
      const source = this.selectedCorrectedSource();
      return source
        ? this.analyzedTokens().filter(
            (token) =>
              vocabularyGlossaryEntry(token, this.glossaryEntries(), source.gameSha256) !== null,
          )
        : [];
    }
    return this.analyzedTokens().filter(isClozeCandidate);
  });

  async ngOnInit(): Promise<void> {
    await Promise.all([this.loadProfiles(), this.loadCorrectedSources()]);
  }

  ngOnDestroy(): void {
    this.tts.cancel();
  }

  protected setProfile(event: Event): void {
    this.selectedProfileId.set((event.target as HTMLSelectElement).value);
    void this.refresh();
  }

  protected setFront(event: Event): void {
    this.front.set((event.target as HTMLInputElement).value);
  }
  protected setBack(event: Event): void {
    this.back.set((event.target as HTMLInputElement).value);
  }
  protected setSource(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.sourceText.set(value);
    if (this.currentExercise()?.template.source.correctedText !== value) this.clearSourceLink();
  }
  protected setDraftAnswer(event: Event): void {
    this.draftAnswer.set((event.target as HTMLTextAreaElement).value);
  }
  protected setType(event: Event): void {
    this.cardType.set((event.target as HTMLSelectElement).value as StudyCardType);
  }

  protected async createProfile(): Promise<void> {
    this.busy.set(true);
    try {
      const profile = {
        id: crypto.randomUUID(),
        name: 'Meu perfil',
        createdAt: Math.floor(Date.now() / 1000),
      };
      await this.study.createProfile(profile);
      await this.loadProfiles(profile.id);
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async addCard(): Promise<void> {
    const profileId = this.selectedProfileId();
    if (!profileId || !this.front().trim() || !this.back().trim()) return;
    this.busy.set(true);
    try {
      await this.study.saveCard({
        profileId,
        cardType: this.cardType(),
        front: this.front().trim(),
        back: this.back().trim(),
        sourceText: this.sourceText().trim() || null,
        gameSha256: this.sourceGameSha256(),
        dialogId: this.sourceDialogId(),
        createdAt: Math.floor(Date.now() / 1000),
      });
      this.front.set('');
      this.back.set('');
      this.sourceText.set('');
      this.clearSourceLink();
      this.savedMessage.set('Cartão salvo. Ele aparece na revisão quando vencer.');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected reveal(): void {
    this.revealed.set(true);
  }

  protected async grade(grade: StudyGrade): Promise<void> {
    const card = this.currentCard();
    if (!card || !this.selectedProfileId()) return;
    this.busy.set(true);
    try {
      await this.study.review(
        this.selectedProfileId(),
        card.id,
        grade,
        Math.floor(Date.now() / 1000),
      );
      this.revealed.set(false);
      this.draftAnswer.set('');
      await this.refresh();
      this.error.set('');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected exportCards(format: 'json' | 'csv' | 'anki'): void {
    const cards = this.activeCards();
    if (!cards.length) return;
    const content =
      format === 'json'
        ? JSON.stringify(
            createStudyCardExport(cards, new Date(), this.includeSourceTextInExport()),
            null,
            2,
          )
        : format === 'csv'
          ? studyCardsCsv(cards, this.includeSourceTextInExport())
          : studyCardsAnkiTsv(cards);
    const extension = format === 'anki' ? 'txt' : format;
    const mime = format === 'json' ? 'application/json' : 'text/plain;charset=utf-8';
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `kotobaboy-cartoes-${format}.${extension}`;
    link.click();
    globalThis.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  protected setIncludeSourceTextInExport(event: Event): void {
    this.includeSourceTextInExport.set((event.target as HTMLInputElement).checked);
  }

  protected setIncludeAttemptSourceDataInExport(event: Event): void {
    this.includeAttemptSourceDataInExport.set((event.target as HTMLInputElement).checked);
  }

  protected async setCardSuspended(card: StudyCard, suspended: boolean): Promise<void> {
    await this.updateCardState(() =>
      this.study.setCardSuspended(card.profileId, card.id, suspended),
    );
  }

  protected async setCardArchived(card: StudyCard, archived: boolean): Promise<void> {
    await this.updateCardState(() => this.study.setCardArchived(card.profileId, card.id, archived));
  }

  protected async exportAttempts(): Promise<void> {
    const profileId = this.selectedProfileId();
    if (!profileId || this.busy()) return;
    this.busy.set(true);
    try {
      const attempts = await this.study.attempts(profileId, 100);
      if (!attempts.length) {
        this.error.set('Este perfil ainda não tem tentativas para exportar.');
        return;
      }
      const content = JSON.stringify(
        createStudyAttemptExport(attempts, new Date(), this.includeAttemptSourceDataInExport()),
        null,
        2,
      );
      const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kotobaboy-tentativas.json';
      link.click();
      globalThis.setTimeout(() => URL.revokeObjectURL(url), 0);
      this.error.set('');
      this.savedMessage.set(`${attempts.length} tentativa(s) exportada(s) localmente.`);
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async importCards(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const profileId = this.selectedProfileId();
    if (!file || !profileId) return;
    if (file.size > 10 * 1024 * 1024) {
      this.error.set('O arquivo de cartões excede 10 MiB.');
      return;
    }
    this.busy.set(true);
    try {
      const imported = parseStudyCardImport(await file.text());
      const now = Math.floor(Date.now() / 1000);
      const added = await this.study.importCards(
        imported.map((card) => ({
          profileId,
          ...card,
          gameSha256: null,
          dialogId: null,
          createdAt: now,
        })),
      );
      this.savedMessage.set(`${added} cartão(ões) novos importados; duplicatas foram ignoradas.`);
      this.error.set('');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async importMobileBackup(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const profileId = this.selectedProfileId();
    if (!file || !profileId) return;
    if (file.size > 10 * 1024 * 1024) {
      this.error.set('O backup móvel excede 10 MiB.');
      return;
    }
    this.busy.set(true);
    try {
      const parsed = parseMobileBackupForDesktopMerge(await file.text());
      const result = await this.study.mergeMobileBackup(profileId, parsed.cards, parsed.events);
      this.savedMessage.set(
        `Merge móvel concluído: ${result.cardsCreated} cartão(ões) criados, ${result.eventsApplied} revisão(ões) aplicadas e ${result.eventsSkipped} já existentes.`,
      );
      this.error.set('');
      await this.refresh();
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async selectCorrectedSource(event: Event): Promise<void> {
    const sourceId = (event.target as HTMLSelectElement).value;
    this.selectedSourceId.set(sourceId);
    this.analyzedTokens.set([]);
    this.glossaryEntries.set([]);
    this.selectedTargetStart.set('');
    this.currentExercise.set(null);
    this.builderOrder.set([]);
    this.exerciseRevealed.set(false);
    this.exerciseFeedback.set('not-checked');
    this.exerciseAttemptSaved.set(false);
    this.exerciseAttemptId = null;
    this.tts.cancel();
    const source = this.correctedSources().find((item) => String(item.dialogId) === sourceId);
    if (!source) return;
    this.sourceLoading.set(true);
    try {
      const [tokensResult, glossaryResult] = await Promise.allSettled([
        this.study.analyzeJapanese(source.correctedText),
        this.study.glossary(source.gameSha256),
      ]);
      if (this.selectedSourceId() === sourceId) {
        if (tokensResult.status === 'fulfilled') this.analyzedTokens.set(tokensResult.value);
        else this.setError(tokensResult.reason);
        if (glossaryResult.status === 'fulfilled') this.glossaryEntries.set(glossaryResult.value);
        else this.setError(glossaryResult.reason);
      }
    } catch (error) {
      this.setError(error);
    } finally {
      this.sourceLoading.set(false);
    }
  }

  protected setClozeTarget(event: Event): void {
    this.selectedTargetStart.set((event.target as HTMLSelectElement).value);
  }

  protected setExerciseType(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.exerciseType.set(
      value === 'reading' ||
        value === 'listening' ||
        value === 'vocabulary' ||
        value === 'sentence-builder'
        ? value
        : 'cloze',
    );
    this.selectedTargetStart.set('');
    this.currentExercise.set(null);
    this.builderOrder.set([]);
    this.exerciseRevealed.set(false);
    this.exerciseFeedback.set('not-checked');
    this.tts.cancel();
  }

  protected generateExercise(): void {
    const source = this.selectedCorrectedSource();
    const target = this.candidateTokens().find(
      (token) => String(token.startUtf16) === this.selectedTargetStart(),
    );
    if (!source || !target) return;
    const exerciseType = this.exerciseType();
    const glossaryEntry =
      exerciseType === 'vocabulary'
        ? vocabularyGlossaryEntry(target, this.glossaryEntries(), source.gameSha256)
        : null;
    if (exerciseType === 'vocabulary' && !glossaryEntry) return;
    try {
      const exerciseSource = {
        dialogId: source.dialogId,
        gameSha256: source.gameSha256,
        correctedText: source.correctedText,
      };
      let exercise: StudyExerciseInstance;
      if (exerciseType === 'vocabulary') {
        if (!glossaryEntry) return;
        exercise = createVocabularyMeaningExercise(
          source.correctedText,
          target,
          exerciseSource,
          glossaryEntry,
        );
      } else if (exerciseType === 'cloze') {
        exercise = createClozeExercise(source.correctedText, target, exerciseSource);
      } else if (exerciseType === 'reading') {
        exercise = createKanjiReadingExercise(source.correctedText, target, exerciseSource);
      } else if (exerciseType === 'listening') {
        exercise = createListeningExercise(source.correctedText, target, exerciseSource);
      } else {
        exercise = createSentenceBuilderExercise(
          source.correctedText,
          this.analyzedTokens(),
          target,
          exerciseSource,
        );
      }
      this.currentExercise.set(exercise);
      this.builderOrder.set(exercise.builderPieces?.map((piece) => piece.id) ?? []);
      this.exerciseAnswer.set('');
      this.exerciseRevealed.set(false);
      this.exerciseFeedback.set('not-checked');
      this.exerciseAttemptSaved.set(false);
      this.exerciseAttemptId = null;
      this.error.set('');
    } catch (error) {
      this.setError(error);
    }
  }

  protected setExerciseAnswer(event: Event): void {
    this.exerciseAnswer.set((event.target as HTMLTextAreaElement).value);
    this.exerciseFeedback.set('not-checked');
    this.exerciseAttemptSaved.set(false);
    this.exerciseAttemptId = null;
  }

  protected moveBuilderPiece(pieceId: string, offset: -1 | 1): void {
    const order = [...this.builderOrder()];
    const index = order.indexOf(pieceId);
    const destination = index + offset;
    if (index < 0 || destination < 0 || destination >= order.length) return;
    [order[index], order[destination]] = [order[destination], order[index]];
    this.builderOrder.set(order);
    this.exerciseAnswer.set('');
    this.exerciseFeedback.set('not-checked');
    this.exerciseAttemptSaved.set(false);
    this.exerciseAttemptId = null;
  }

  protected async checkExerciseAnswer(): Promise<void> {
    const exercise = this.currentExercise();
    const profileId = this.selectedProfileId();
    if (!exercise || !profileId || this.busy()) return;
    const answer =
      exercise.template.objective === 'sentence-builder'
        ? this.orderedBuilderPieces()
            .map((piece) => piece.text)
            .join('')
        : this.exerciseAnswer();
    this.exerciseAnswer.set(answer);
    const result = evaluateExactClozeAnswer(answer, exercise.template.rubric.acceptedAnswers);
    this.exerciseFeedback.set(result);
    if (result === 'empty') return;
    this.exerciseRevealed.set(true);
    if (this.exerciseAttemptSaved()) return;

    this.exerciseAttemptId ??= crypto.randomUUID();
    const token = exercise.target;
    const attempt = {
      eventId: this.exerciseAttemptId,
      profileId,
      objective: exercise.template.objective,
      answer,
      correct: result === 'correct',
      exerciseSnapshot: JSON.stringify(exercise),
      rubricSnapshot: JSON.stringify(exercise.template.rubric),
      item: {
        itemType: 'lexeme' as const,
        lemma: token.lemma?.trim() || token.surface,
        reading: token.reading,
        senseKey: null,
      },
      gameSha256: exercise.template.source.gameSha256,
      dialogId: exercise.template.source.dialogId,
      sourceText: exercise.template.source.correctedText,
      occurredAt: Math.floor(Date.now() / 1000),
    };

    this.busy.set(true);
    try {
      await this.study.recordAttempt(attempt);
      this.exerciseAttemptSaved.set(true);
      this.savedMessage.set('Tentativa salva localmente e associada ao conhecimento do perfil.');
      this.error.set('');
      if (this.selectedProfileId() === profileId) {
        try {
          this.exerciseAttempts.set(await this.study.attempts(profileId));
        } catch {
          this.error.set('Tentativa salva, mas o histórico local não pôde ser atualizado.');
        }
      }
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected revealExerciseAnswer(): void {
    this.exerciseRevealed.set(true);
  }

  protected async toggleListeningPlayback(): Promise<void> {
    if (this.ttsPlayback().status === 'speaking') {
      this.tts.cancel();
      return;
    }
    const exercise = this.currentExercise();
    if (exercise?.template.objective !== 'audio-listening') return;
    await this.speakJapaneseText(exercise.target.surface);
  }

  protected async playAudioCard(card: StudyCard): Promise<void> {
    if (card.cardType === 'audio') await this.speakJapaneseText(card.front);
  }

  private async speakJapaneseText(text: string): Promise<void> {
    this.tts.refreshVoices();
    const voice = this.ttsVoices()[0];
    if (!voice) {
      this.error.set(this.ttsPlayback().message);
      return;
    }
    try {
      await this.tts.speak({
        text,
        voiceId: voice.id,
        rate: 1,
        volume: this.tts.mixerPreferences().ttsVolume,
        repeatCount: 1,
        repeatDelayMs: 0,
      });
      this.error.set('');
    } catch (error) {
      this.setError(error);
    }
  }

  protected exerciseObjectiveLabel(
    objective: StudyExerciseInstance['template']['objective'],
  ): string {
    switch (objective) {
      case 'particle-cloze':
        return 'Lacuna de partícula';
      case 'conjugation-cloze':
        return 'Lacuna de conjugação';
      case 'kanji-reading':
        return 'Leitura de kanji';
      case 'audio-listening':
        return 'Desafio de escuta';
      case 'vocabulary-meaning':
        return 'Significado do gloss\u00e1rio';
      case 'sentence-builder':
        return 'Montagem de frase';
    }
  }

  protected formatAttemptDate(timestamp: number): string {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(timestamp * 1000));
  }

  protected attemptDateTime(timestamp: number): string {
    return new Date(timestamp * 1000).toISOString();
  }

  protected useExerciseAsCard(): void {
    const exercise = this.currentExercise();
    if (!exercise) return;
    const objective = exercise.template.objective;
    const isReading = objective === 'kanji-reading';
    const isListening = objective === 'audio-listening';
    const isVocabulary = objective === 'vocabulary-meaning';
    this.cardType.set(
      isListening ? 'audio' : isReading ? 'kanji' : isVocabulary ? 'word' : 'phrase',
    );
    this.front.set(
      isReading || isListening || isVocabulary ? exercise.target.surface : exercise.prompt,
    );
    this.back.set(exercise.template.rubric.acceptedAnswers[0] ?? '');
    this.sourceText.set(exercise.template.source.correctedText);
    this.sourceGameSha256.set(exercise.template.source.gameSha256);
    this.sourceDialogId.set(exercise.template.source.dialogId);
    this.savedMessage.set(
      'Exercício vinculado ao diálogo revisado; salve o cartão abaixo quando estiver pronto.',
    );
  }

  private async loadProfiles(preferredId = ''): Promise<void> {
    try {
      this.profiles.set(await this.study.profiles());
      const nextId = preferredId || this.profiles()[0]?.id || '';
      this.selectedProfileId.set(nextId);
      if (!nextId) {
        this.cards.set([]);
        return;
      }
      await this.refresh();
    } catch (error) {
      this.setError(error);
    }
  }

  private async loadCorrectedSources(): Promise<void> {
    try {
      this.correctedSources.set(await this.study.correctedSources());
    } catch (error) {
      this.setError(error);
    }
  }

  private selectedCorrectedSource(): StudyCorrectedSource | null {
    return (
      this.correctedSources().find(
        (source) => String(source.dialogId) === this.selectedSourceId(),
      ) ?? null
    );
  }

  private clearSourceLink(): void {
    this.sourceGameSha256.set(null);
    this.sourceDialogId.set(null);
  }

  private async refresh(resetIndex = true): Promise<void> {
    if (resetIndex) this.currentIndex.set(0);
    this.revealed.set(false);
    const profileId = this.selectedProfileId();
    if (!profileId) {
      this.cards.set([]);
      this.allCards.set([]);
      this.exerciseAttempts.set([]);
      return;
    }
    const [due, all, attempts] = await Promise.all([
      this.study.dueCards(profileId, Math.floor(Date.now() / 1000)),
      this.study.allCards(profileId),
      this.study.attempts(profileId),
    ]);
    this.cards.set(due);
    this.allCards.set(all);
    this.exerciseAttempts.set(attempts);
  }

  private async updateCardState(update: () => Promise<boolean>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const updated = await update();
      if (!updated) throw new Error('O cartão não pertence ao perfil selecionado.');
      await this.refresh();
      this.savedMessage.set('Estado do cartão atualizado. O histórico de revisões foi preservado.');
    } catch (error) {
      this.setError(error);
    } finally {
      this.busy.set(false);
    }
  }

  private setError(error: unknown): void {
    this.error.set(error instanceof Error ? error.message : String(error));
  }
}
