import type { JapaneseTokenSummary } from './japanese-analysis.model';

export interface AssistanceLearningEvidenceInput {
  profileId: string;
  captureId: string;
  targetKey: string;
  gameSha256: string;
  dialogId: number | null;
  occurredAt: number;
  token: JapaneseTokenSummary;
}
