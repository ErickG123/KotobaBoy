import type { StudyAttempt, StudyAttemptExportPackage } from '../models/study-card.model';

const MAX_ATTEMPTS = 100;

export function createStudyAttemptExport(
  attempts: StudyAttempt[],
  exportedAt = new Date(),
  includeSourceData = false,
): StudyAttemptExportPackage {
  const exportedAtIso = exportedAt.toISOString();
  return {
    schemaVersion: 1,
    format: 'kotobaboy-study-attempts',
    exportedAt: exportedAtIso,
    manifest: {
      schemaVersion: 1,
      sections: ['attempts'],
      includesSourceData: includeSourceData,
      maximumIncluded: MAX_ATTEMPTS,
    },
    attempts: attempts.slice(0, MAX_ATTEMPTS).map((attempt) => ({
      objective: attempt.objective,
      answer: attempt.answer,
      correct: attempt.correct,
      item: {
        itemType: attempt.item.itemType,
        lemma: attempt.item.lemma,
        reading: attempt.item.reading,
      },
      occurredAt: attempt.occurredAt,
      ...(includeSourceData
        ? {
            exerciseSnapshot: attempt.exerciseSnapshot,
            rubricSnapshot: attempt.rubricSnapshot,
            gameSha256: attempt.gameSha256,
            dialogId: attempt.dialogId,
          }
        : {}),
    })),
  };
}
