export interface ReadingSource {
  sourceId: string;
  kind: 'local-text' | 'local-image';
  displayName: string;
  contentHash: string;
  characterCount: number | null;
  capabilities: { textAnalysis: true; frames: false; replay: false; ocr: boolean };
}

export interface ReadingImagePage {
  source: ReadingSource;
  bytes: Uint8Array;
  objectUrl: string;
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
