import type { LearningEvidence } from '../../knowledge-map/public-api';
import type { AssistanceLearningEvidenceInput } from '../models/assistance-learning-evidence.model';

export function createAssistanceLearningEvidence(
  input: AssistanceLearningEvidenceInput,
): LearningEvidence | null {
  const lemma = input.token.lemma?.trim() || input.token.surface.trim();
  const reading = input.token.reading?.trim() || '';
  if (
    !input.profileId ||
    !input.captureId ||
    !input.targetKey ||
    !input.gameSha256 ||
    !lemma ||
    !reading ||
    !Number.isSafeInteger(input.occurredAt) ||
    input.occurredAt <= 0
  ) {
    return null;
  }
  return {
    eventId: `assistance:${input.captureId}:${input.targetKey}`,
    profileId: input.profileId,
    item: { itemType: 'lexeme', lemma, reading, senseKey: null },
    dimension: 'reading',
    eventType: 'reveal',
    correct: null,
    gameSha256: input.gameSha256,
    dialogId: input.dialogId,
    occurredAt: input.occurredAt,
  };
}
