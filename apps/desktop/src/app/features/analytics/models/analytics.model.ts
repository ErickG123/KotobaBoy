export interface DailyLearningAggregate {
  utcDay: string;
  exposures: number;
  lookups: number;
  reveals: number;
  answers: number;
  correctAnswers: number;
  selfAssessments: number;
  srsReviews: number;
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
