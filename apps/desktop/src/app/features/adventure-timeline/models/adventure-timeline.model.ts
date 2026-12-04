export type AdventureEventType =
  | 'sessionStarted'
  | 'sessionEnded'
  | 'dialog'
  | 'vocabulary'
  | 'review'
  | 'note'
  | 'bookmark'
  | 'screenshot'
  | 'saveState'
  | 'rewind';

export interface AdventureEvent {
  eventId: string;
  eventType: AdventureEventType;
  gameSha256: string | null;
  sessionId: string | null;
  profileId: string | null;
  dialogId: number | null;
  title: string;
  detail: string;
  occurredAt: number;
}

export interface AdventureProfile {
  id: string;
  name: string;
  createdAt: number;
}

export interface AdventureSessionSummary {
  sessionId: string;
  gameSha256: string | null;
  startedAt: number;
  endedAt: number | null;
  endReason: string | null;
}

export interface TimelineCursor {
  occurredAt: number;
  eventId: string;
}

export interface AdventureSnapshotReference {
  slotId: 'slot-1' | 'slot-2' | 'slot-3' | 'slot-4' | 'slot-5';
  savedAt: string;
}

export interface PersonalNoteInput {
  id: number | null;
  profileId: string;
  gameSha256: string | null;
  sessionId: string | null;
  dialogId: number | null;
  title: string;
  note: string;
}

export interface ContextBookmarkInput {
  id: number | null;
  profileId: string;
  gameSha256: string | null;
  sessionId: string | null;
  dialogId: number | null;
  title: string;
  contextText: string;
}

export interface AdventureTimelineGroup {
  key: string;
  label: string;
  events: AdventureEvent[];
}
