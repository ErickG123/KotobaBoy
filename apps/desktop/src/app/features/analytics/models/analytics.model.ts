export interface DailyLearningAggregate {
  localDay: string;
  exposures: number;
  lookups: number;
  reveals: number;
  answers: number;
  correctAnswers: number;
  selfAssessments: number;
  srsReviews: number;
}

export interface LearningDayWindow {
  localDay: string;
  startAt: number;
  endAt: number;
}

export interface AnalyticsProfileSettings {
  timezone: string;
}

export interface LearnerProfile {
  id: string;
  name: string;
  createdAt: number;
}

export interface DailyReviewGoal {
  profileId: string;
  target: number;
  updatedAt: number;
}

export interface KnowledgeEstimate {
  item: { itemType: string; lemma: string; reading: string | null; senseKey: string | null };
  dimension: string;
  status: string;
  evidenceCount: number;
  correctCount: number;
  policyVersion: string;
}

export interface AnalyticsReportPayload {
  schemaVersion: 1;
  algorithmVersion: string;
  exportedAt: string;
  profileId: string;
  periodDays: number;
  gameSha256: string | null;
  timezone: string;
  totals: {
    exposures: number;
    lookups: number;
    reveals: number;
    answers: number;
    correct: number;
    reviews: number;
  };
  knowledgeStatusCounts: Record<string, number>;
  daily: DailyLearningAggregate[];
}

export type AnalyticsReportFormat = 'json' | 'csv' | 'markdown';
