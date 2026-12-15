export type StudyAssistanceMode = 'manual' | 'assisted' | 'immersion' | 'study' | 'jlpt';

export type JlptTargetLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export interface StudyWorkspaceContext {
  learnerId: string;
  sourceId: string;
  dialogueRevision: number;
  branchId: string;
  assistanceMode: StudyAssistanceMode;
  jlptTarget: JlptTargetLevel;
}

export interface StudyTokenInput {
  surface: string;
  lemma: string;
  reading: string;
  unicodeStart: number;
  unicodeEnd: number;
  jlptLevel: string | null;
}

export interface StudyTokenView extends StudyTokenInput {
  jlptProvenance: 'verified_dataset' | 'unknown';
  revealed: boolean;
}

export interface LearningStudioInput {
  originalText: string;
  correctedText: string | null;
  tokens: StudyTokenInput[];
  literalTranslation: string | null;
  naturalTranslation: string | null;
  returnCheckpointId: string | null;
}

export interface LearningStudioViewModel {
  context: StudyWorkspaceContext;
  originalText: string;
  correctedText: string | null;
  tokens: StudyTokenView[];
  visibleLiteralTranslation: string | null;
  visibleNaturalTranslation: string | null;
  hiddenLiteralTranslation: string | null;
  hiddenNaturalTranslation: string | null;
  translationRevealed: boolean;
  returnCheckpointId: string | null;
}
