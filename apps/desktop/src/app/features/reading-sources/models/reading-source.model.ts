export interface ReadingSource {
  sourceId: string;
  kind: 'local-text' | 'local-image';
  displayName: string;
  contentHash: string;
  characterCount: number | null;
  capabilities: { textAnalysis: true; frames: false; replay: false; ocr: boolean };
}

export interface ReadingProfile {
  id: string;
  name: string;
  createdAt: number;
}

export interface ReadingCaptureInput {
  profileId: string;
  sourceKind: 'local-text' | 'local-image';
  contentHash: string;
  displayName: string;
  textSnapshot: string;
  createdAt: number;
}

export interface ReadingCapture extends ReadingCaptureInput {
  id: number;
}

export interface ReadingPositionInput {
  profileId: string;
  editionHash: string;
  pageIndex: number;
  direction: 'rtl' | 'ltr';
  zoomPercent: number;
  updatedAt: number;
}

export type ReadingPosition = ReadingPositionInput;

export interface ReadingImagePage {
  source: ReadingSource;
  bytes: Uint8Array;
  objectUrl: string;
}

export interface ReadingImageSelection {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ReadingImageRegion {
  id: number;
  selection: ReadingImageSelection;
}

export interface ReadingImageCropBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ReaderToken {
  surface: string;
  lemma: string | null;
  reading: string | null;
  partOfSpeech: string | null;
  startUtf16: number;
  endUtf16: number;
  grammarHints: Array<{ ruleId: string; descriptionPtBr: string; rulesetVersion: string }>;
}

export interface ReaderAnalysis {
  tokens: ReaderToken[];
  grammar: Array<{ original: string; alternativesPtBr: string[] }>;
}

export interface ReaderTranslation {
  text: string;
  model: string;
  provider: string;
  providerVersion: string;
  context: string;
  uncertain: boolean;
}
