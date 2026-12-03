export interface NormalizedStrokePoint {
  x: number;
  y: number;
}

export interface StrokeReference {
  order: number;
  path: string;
  type: string;
}

export interface KanjiStrokeData {
  literal: string;
  viewBox: [number, number, number, number];
  strokeCount: number;
  strokes: StrokeReference[];
  datasetRelease: string;
}

export interface StrokeFeedback {
  status: 'unknown' | 'incomplete' | 'approximate-match' | 'needs-practice';
  expectedStrokeCount: number;
  drawnStrokeCount: number;
  approximateMatchCount: number;
  tolerance: number;
  message: string;
}

export interface KanjiStudySummary {
  readings: string[];
  meaningsPt: string[];
}
