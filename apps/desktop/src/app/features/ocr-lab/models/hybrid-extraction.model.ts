export type ExtractionMethod = 'ocr' | 'memory_char_table' | 'tile_atlas';

export interface ExtractionCandidate {
  id: string;
  method: ExtractionMethod;
  raw: string;
  normalized: string;
  sourceRef: string;
  qualityKind: string;
  qualityValue: number | null;
  warnings: string[];
}

export interface ExtractionResolution {
  candidates: ExtractionCandidate[];
  chosenId: string | null;
  rationale: string;
  fallbackReason: string | null;
}
