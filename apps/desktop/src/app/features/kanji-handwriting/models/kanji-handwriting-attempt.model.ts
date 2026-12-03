import type { NormalizedStrokePoint } from './kanji-stroke.model';

export interface KanjiHandwritingProfile {
  id: string;
  name: string;
  createdAt: number;
}

export interface KanjiHandwritingAttemptInput {
  profileId: string;
  literal: string;
  datasetRelease: string;
  strokes: NormalizedStrokePoint[][];
  feedbackStatus: 'unknown' | 'incomplete' | 'approximate-match' | 'needs-practice';
  createdAt: number;
}

export interface KanjiHandwritingAttempt extends KanjiHandwritingAttemptInput {
  id: number;
}
