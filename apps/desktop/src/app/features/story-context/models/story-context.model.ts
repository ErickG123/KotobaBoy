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
