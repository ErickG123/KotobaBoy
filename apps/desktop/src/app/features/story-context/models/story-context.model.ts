export type KnowledgeEntityType = 'character' | 'place' | 'item' | 'mission' | 'event' | 'term';
export type KnowledgeOrigin = 'observation' | 'inference' | 'humanConfirmed';

export interface KnowledgeEntity {
  id: number;
  gameSha256: string;
  entityType: KnowledgeEntityType;
  canonicalName: string;
  aliases: string[];
}

export interface KnowledgeAssertion {
  id: number;
  entityId: number;
  gameSha256: string;
  sessionId: string;
  dialogId: number;
  statement: string;
  origin: KnowledgeOrigin;
  sourceText: string;
  capturedAt: number;
  deletedAt: number | null;
}

export interface KnowledgeAssertionRevision {
  id: number;
  assertionId: number;
  statement: string;
  origin: KnowledgeOrigin;
  createdAt: number;
}

export interface SpeakerProfile {
  id: number;
  gameSha256: string;
  entityId: number;
  pronouns: string | null;
  honorifics: string | null;
  formality: string | null;
  contractions: string | null;
  dialect: string | null;
  recurringExpressions: string[];
}

export type SpeakerProfileDraft = Omit<SpeakerProfile, 'id' | 'gameSha256'>;

export interface DialogSpeakerAssignment {
  dialogId: number;
  speakerProfileId: number | null;
}

export interface DialogSpeakerAssignmentHistory {
  id: number;
  dialogId: number;
  previousSpeakerProfileId: number | null;
  newSpeakerProfileId: number | null;
  changedAt: number;
}

export interface KnowledgeAssertionConflict {
  id: number;
  gameSha256: string;
  assertionAId: number;
  assertionBId: number;
  status: 'open' | 'resolved';
  winningAssertionId: number | null;
  resolutionNote: string;
  createdAt: number;
  resolvedAt: number | null;
}

export interface StoryDialogSummary {
  id: number;
  sessionId: string;
  rawText: string;
  correctedText: string | null;
  capturedAt: number;
}

export interface ContextBundle {
  dialogIds: number[];
  text: string;
}

export interface StoryLearnerProfile {
  id: string;
  name: string;
}
