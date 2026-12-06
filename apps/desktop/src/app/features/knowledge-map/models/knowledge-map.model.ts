export type KnowledgeItemType = 'lexeme' | 'kanji' | 'grammar';
export type KnowledgeDimension =
  'recognition' | 'meaning' | 'reading' | 'sentenceUse' | 'retention' | 'writing';
export type KnowledgeEventType =
  'exposure' | 'lookup' | 'reveal' | 'answer' | 'review' | 'selfAssessment';

export interface LearnerProfile {
  id: string;
  name: string;
  createdAt: number;
}

export interface LearningItemKey {
  itemType: KnowledgeItemType;
  lemma: string;
  reading: string | null;
  senseKey: string | null;
}

export interface KnowledgeEstimate {
  item: LearningItemKey;
  dimension: KnowledgeDimension;
  status: 'unknown' | 'studying' | 'recognized' | 'consolidated';
  evidenceCount: number;
  correctCount: number;
  policyVersion: string;
}

export interface LearningEvidence {
  eventId: string;
  profileId: string;
  item: LearningItemKey;
  dimension: KnowledgeDimension;
  eventType: KnowledgeEventType;
  correct: boolean | null;
  gameSha256: string | null;
  dialogId: number | null;
  occurredAt: number;
}

export interface KnowledgeEvidenceRecord extends LearningEvidence {
  excludedAt: number | null;
}

export interface KnowledgeProfileArchive {
  formatVersion: 1;
  profile: LearnerProfile;
  settings?: LearningProfileSettings;
  evidence: KnowledgeEvidenceRecord[];
}

export interface AssessmentPolicy {
  version: 'qualitative-v1' | 'qualitative-custom-v1';
  minimumEvidence: number;
  recognizedThresholdMilli: number;
  consolidatedThresholdMilli: number;
}

export interface LearningProfileSettings {
  timezone: string;
  assessmentPolicy: AssessmentPolicy;
}
