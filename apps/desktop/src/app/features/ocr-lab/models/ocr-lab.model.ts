import type { OcrPreprocessing } from '../../../shared/models/ocr-image.model';

export interface OcrLabRegion {
  id: string;
  order: number;
  x: number;
  y: number;
  width: number;
  height: number;
  name?: string;
  preprocessing?: OcrPreprocessing;
}

export interface OcrLabResult {
  regionId: string;
  rawText: string;
  correctedText: string;
  groundTruthText: string;
  preprocessing: OcrPreprocessing;
  elapsedMs: number | null;
  error: string | null;
}

export interface OcrLabRunExport {
  schemaVersion: 1;
  generatedAt: string;
  engine: 'local-manga-ocr';
  comparison: 'exact Unicode code points; no normalization; dakuten, punctuation and variants preserved';
  imageSize: OcrLabImageSize | null;
  preprocessing: OcrPreprocessing;
  results: Array<{
    order: number;
    region: Pick<OcrLabRegion, 'x' | 'y' | 'width' | 'height' | 'name'>;
    preprocessing: OcrPreprocessing;
    rawText: string;
    correctedText: string;
    groundTruthText: string;
    rawCharacterErrorRate: number | null;
    correctedCharacterErrorRate: number | null;
    elapsedMs: number | null;
    error: string | null;
  }>;
}

export interface OcrLabSelection {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface OcrLabImageSize {
  width: number;
  height: number;
}

export interface OcrLabPoint {
  x: number;
  y: number;
}
