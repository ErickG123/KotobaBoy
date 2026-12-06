import type { StudyAttempt } from '../models/study-card.model';
import { createStudyAttemptExport } from './study-attempt-export.util';

function attempt(eventId: string): StudyAttempt {
  return {
    eventId,
    objective: 'kanji-reading',
    answer: 'よむ',
    correct: true,
    exerciseSnapshot: '{"source":"日本語の文"}',
    rubricSnapshot: '{"acceptedAnswers":["よむ"]}',
    item: { itemType: 'lexeme', lemma: '読む', reading: 'ヨム', senseKey: null },
    gameSha256: 'a'.repeat(64),
    dialogId: 12,
    occurredAt: 1_765_000_000,
  };
}

describe('createStudyAttemptExport', () => {
  it('exports learner answers without source snapshots or local identifiers by default', () => {
    const exported = createStudyAttemptExport(
      [attempt('private-event')],
      new Date('2026-12-06T00:00:00.000Z'),
    );
    expect(exported.format).toBe('kotobaboy-study-attempts');
    expect(exported.manifest.includesSourceData).toBe(false);
    expect(exported.attempts[0]).toEqual({
      objective: 'kanji-reading',
      answer: 'よむ',
      correct: true,
      item: { itemType: 'lexeme', lemma: '読む', reading: 'ヨム' },
      occurredAt: 1_765_000_000,
    });
    expect(JSON.stringify(exported)).not.toContain('private-event');
    expect(JSON.stringify(exported)).not.toContain('日本語の文');
  });

  it('includes snapshots and source identifiers only after explicit opt-in', () => {
    const exported = createStudyAttemptExport([attempt('event')], new Date(), true);
    expect(exported.manifest.includesSourceData).toBe(true);
    expect(exported.attempts[0]).toMatchObject({
      exerciseSnapshot: '{"source":"日本語の文"}',
      rubricSnapshot: '{"acceptedAnswers":["よむ"]}',
      gameSha256: 'a'.repeat(64),
      dialogId: 12,
    });
  });

  it('limits an export to the 100 most recent attempts supplied by storage', () => {
    const exported = createStudyAttemptExport(
      Array.from({ length: 105 }, (_, index) => ({
        ...attempt(`event-${index}`),
        answer: `${index}`,
      })),
    );
    expect(exported.attempts).toHaveLength(100);
    expect(exported.attempts[0]?.answer).toBe('0');
    expect(exported.manifest.maximumIncluded).toBe(100);
  });
});
