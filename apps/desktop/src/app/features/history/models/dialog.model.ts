export interface DialogTranslationRecord {
  provider: string;
  model: string;
  providerVersion: string;
  context: string;
  translatedText: string;
  createdAt: number;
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
  preprocessing: string | null;
  ocrElapsedMs: number | null;
  capturedAt: number;
  translations: DialogTranslationRecord[];
}
