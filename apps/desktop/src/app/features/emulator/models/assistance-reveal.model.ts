import type { AssistanceLevel } from '../../../shared/models/preferences.model';

export type AssistanceRevealKind =
  'furigana' | 'vocabulary' | 'grammar' | 'translation' | 'listening-answer';
export type AssistanceRevealReason =
  | 'token-selection'
  | 'sentence-selection'
  | 'level-change'
  | 'immersion-toggle'
  | 'challenge-answer';

export interface AssistanceRevealEvent {
  id: string;
  captureId: string;
  kind: AssistanceRevealKind;
  targetKey: string;
  assistanceLevel: AssistanceLevel;
  occurredAt: number;
  reason: AssistanceRevealReason;
  consented: true;
}
