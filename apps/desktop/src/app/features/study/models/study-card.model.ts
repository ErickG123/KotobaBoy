export type StudyCardType = 'word' | 'phrase' | 'kanji' | 'grammar' | 'audio';
export type StudyGrade = 0 | 1 | 2 | 3;

export interface StudyCardInput {
  profileId: string;
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
  gameSha256: string | null;
  dialogId: number | null;
  createdAt: number;
}

export interface StudyCard {
  id: number;
  profileId: string;
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
  gameSha256: string | null;
  dialogId: number | null;
  dueAt: number;
  intervalDays: number;
  repetitions: number;
  easeMilli: number;
  algorithmVersion: string;
  suspendedAt: number | null;
  archivedAt: number | null;
}

export interface StudySchedule {
  dueAt: number;
  intervalDays: number;
  repetitions: number;
  easeMilli: number;
  algorithmVersion: string;
}

export interface StudyCardExportItem {
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
}

export interface StudyCardExportPackage {
  schemaVersion: 2;
  format: 'kotobaboy-study-cards';
  exportedAt: string;
  manifest: StudyTransferManifest;
  cards: StudyCardExportItem[];
}

export interface StudyTransferManifest {
  schemaVersion: 1;
  exportedAt: string;
  sections: ['cards'];
  includesSourceText: boolean;
}

export interface StudyAttemptExportItem {
  objective: StudyExerciseObjective;
  answer: string;
  correct: boolean;
  item: {
    itemType: string;
    lemma: string;
    reading: string | null;
  };
  occurredAt: number;
  exerciseSnapshot?: string;
  rubricSnapshot?: string;
  gameSha256?: string;
  dialogId?: number | null;
}

export interface StudyAttemptExportPackage {
  schemaVersion: 1;
  format: 'kotobaboy-study-attempts';
  exportedAt: string;
  manifest: {
    schemaVersion: 1;
    sections: ['attempts'];
    includesSourceData: boolean;
    maximumIncluded: 100;
  };
  attempts: StudyAttemptExportItem[];
}

export interface StudyCardImportItem {
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
}

export interface StudyCorrectedSource {
  dialogId: number;
  gameSha256: string;
  correctedText: string;
  capturedAt: number;
}

export interface StudyExerciseToken {
  surface: string;
  startUtf16: number;
  endUtf16: number;
  lemma: string | null;
  reading: string | null;
  partOfSpeech: string | null;
  conjugationForm: string | null;
  dictionaryVersion: string;
}

export type StudyExerciseObjective =
  | 'particle-cloze'
  | 'conjugation-cloze'
  | 'kanji-reading'
  | 'audio-listening'
  | 'vocabulary-meaning'
  | 'sentence-builder';
export type StudyExerciseDifficulty = 'unknown';

export interface StudyExerciseSource {
  dialogId: number;
  gameSha256: string;
  correctedText: string;
}

export interface StudyAnswerRubric {
  method: 'exact-nfc-trim';
  acceptedAnswers: string[];
  description: string;
}

export interface StudyExerciseTemplate {
  objective: StudyExerciseObjective;
  difficulty: StudyExerciseDifficulty;
  rubric: StudyAnswerRubric;
  explanation: string;
  source: StudyExerciseSource;
  dictionaryVersion: string;
  version: 'kotobaboy-study-exercise-v1';
}

export interface StudySentenceBuilderPiece {
  id: string;
  text: string;
}

export interface StudyVocabularyGlossarySnapshot {
  id: number;
  gameSha256: string | null;
  sourceTerm: string;
  preferredTranslation: string;
  aliases: string[];
  excludeFromReview: boolean;
}

export interface StudyGlossaryEntry extends StudyVocabularyGlossarySnapshot {
  reading: string | null;
  note: string | null;
  updatedAt: number;
}

export interface StudyExerciseInstance {
  prompt: string;
  target: StudyExerciseToken;
  template: StudyExerciseTemplate;
  builderPieces?: StudySentenceBuilderPiece[];
  vocabularyGlossary?: StudyVocabularyGlossarySnapshot;
}

export interface StudyAttemptInput {
  eventId: string;
  profileId: string;
  objective: StudyExerciseObjective;
  answer: string;
  correct: boolean;
  exerciseSnapshot: string;
  rubricSnapshot: string;
  item: {
    itemType: 'lexeme';
    lemma: string;
    reading: string | null;
    senseKey: null;
  };
  gameSha256: string;
  dialogId: number;
  sourceText: string;
  occurredAt: number;
}

export interface StudyAttempt {
  eventId: string;
  objective: StudyExerciseObjective;
  answer: string;
  correct: boolean;
  exerciseSnapshot: string;
  rubricSnapshot: string;
  item: {
    itemType: string;
    lemma: string;
    reading: string | null;
    senseKey: null;
  };
  gameSha256: string;
  dialogId: number | null;
  occurredAt: number;
}

export interface MobileStudyMergeCardInput {
  id: string;
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
}

export interface MobileStudyMergeEventInput {
  id: string;
  cardId: string;
  parentEventId: string | null;
  grade: StudyGrade;
  reviewedAt: number;
}

export interface MobileStudyMergeResult {
  cardsCreated: number;
  eventsApplied: number;
  eventsSkipped: number;
}
