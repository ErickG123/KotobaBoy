import { describe, expect, it } from 'vitest';
import { formatAnalyticsReport } from './analytics-report.util';
import type { AnalyticsReportPayload } from '../models/analytics.model';

const payload: AnalyticsReportPayload = {
  schemaVersion: 1,
  algorithmVersion: 'profile-local-day-event-aggregate-v1',
  exportedAt: '2026-12-06T12:00:00.000Z',
  profileId: 'aluno,"東京"',
  periodDays: 2,
  gameSha256: null,
  timezone: 'Asia/Tokyo',
  totals: {
    exposures: 2,
    lookups: 3,
    reveals: 1,
    answers: 2,
    correct: 1,
    reviews: 4,
  },
  knowledgeStatusCounts: { known: 1 },
  daily: [
    {
      localDay: '2026-12-05',
      exposures: 2,
      lookups: 3,
      reveals: 1,
      answers: 2,
      correctAnswers: 1,
      selfAssessments: 0,
      srsReviews: 4,
    },
  ],
};

describe('formatAnalyticsReport', () => {
  it('serializes JSON without losing Japanese text or report metadata', () => {
    expect(JSON.parse(formatAnalyticsReport(payload, 'json'))).toEqual(payload);
  });

  it('includes period, timezone, versions, sample size, and escaped profile in CSV', () => {
    const result = formatAnalyticsReport(payload, 'csv');
    const [header, row] = result.split('\r\n');

    expect(header).toContain('algorithmVersion');
    expect(header).toContain('sampleDays');
    expect(row).toContain('"aluno,""東京"""');
    expect(row).toContain('Asia/Tokyo');
    expect(row).toContain('2026-12-05');
  });

  it('includes summary metrics and escapes table separators in Markdown', () => {
    const result = formatAnalyticsReport({ ...payload, profileId: '日本|語' }, 'markdown');

    expect(result).toContain('Fuso do perfil: Asia/Tokyo');
    expect(result).toContain('profile-local-day-event-aggregate-v1');
    expect(result).toContain('2026-12-05');
    expect(result).toContain('日本\\|語');
    expect(result).toContain('Respostas corretas: 1');
  });

  it('produces a readable empty-data report', () => {
    const result = formatAnalyticsReport({ ...payload, daily: [] }, 'markdown');

    expect(result).toContain('Amostra: 0 dias');
    expect(result).toContain('| — | 0 | 0 | 0 | 0 | 0 | 0 |');
  });
});
