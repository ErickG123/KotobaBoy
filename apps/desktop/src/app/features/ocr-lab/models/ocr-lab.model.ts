import type { OcrPreprocessing } from '../../../shared/models/ocr-image.model';

export interface OcrLabRegion {
  id: string;
  order: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrLabResult {
  regionId: string;
  rawText: string;
  correctedText: string;
  preprocessing: OcrPreprocessing;
  elapsedMs: number | null;
  error: string | null;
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
