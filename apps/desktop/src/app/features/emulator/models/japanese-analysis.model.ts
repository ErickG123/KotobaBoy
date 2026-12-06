export interface GrammarHint {
  ruleId: string;
  descriptionPtBr: string;
  rulesetVersion: string;
}

export interface JapaneseTokenSummary {
  surface: string;
  dictionaryVersion: string;
  startByte: number;
  endByte: number;
  startUtf16: number;
  endUtf16: number;
  lemma: string | null;
  reading: string | null;
  partOfSpeech: string | null;
  conjugationType: string | null;
  conjugationForm: string | null;
  grammarHints: GrammarHint[];
  estimatedJlpt: string | null;
}

export interface DictionaryWord {
  forms: string[];
  glosses: Array<{
    language: string;
    definitions: string[];
  }>;
}

export interface KanjiInfo {
  literal: string;
  misc?: {
    jlptLevel?: number;
  };
  readingMeaning?: {
    groups: Array<{
      readings: Array<{ value: string }>;
      meanings: Array<{ lang?: string; value: string }>;
    }>;
  };
}

export interface TranslationResult {
  text: string;
  model: string;
  provider: string;
  providerVersion: string;
  context: string;
  uncertain: boolean;
}

export interface OcrCaptureMetadata {
  cropSha256: string;
  roiX: number;
  roiY: number;
  roiWidth: number;
  roiHeight: number;
  frameWidth: number;
  frameHeight: number;
  frameSequence?: number;
  preprocessing: OcrPreprocessing;
  ocrElapsedMs: number;
}
import type { OcrPreprocessing } from '../../../shared/models/ocr-image.model';
