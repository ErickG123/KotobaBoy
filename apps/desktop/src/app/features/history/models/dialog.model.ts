export interface DialogTranslationRecord {
  provider: string;
  model: string;
  providerVersion: string;
  context: string;
  translatedText: string;
  createdAt: number;
}

export interface DialogTranslationRevision {
  id: number;
  sourceText: string;
  context: string;
  naturalText: string;
  literalText: string | null;
  explanationText: string | null;
  restoredFromId: number | null;
  reviewedAt: number;
}

export interface DialogRecord {
  id: number;
  gameSha256: string;
  sessionId: string;
  rawText: string;
  correctedText: string | null;
  ocrModel: string | null;
  cropSha256: string | null;
  roiX: number | null;
  roiY: number | null;
  roiWidth: number | null;
  roiHeight: number | null;
  frameWidth: number | null;
  frameHeight: number | null;
  frameSequence: number | null;
  preprocessing: string | null;
  ocrElapsedMs: number | null;
  capturedAt: number;
  translations: DialogTranslationRecord[];
  translationRevisions: DialogTranslationRevision[];
}

export interface TranslationMemorySuggestion {
  sourceText: string;
  naturalText: string;
  revisionId: number;
  similarityPercent: number;
}
