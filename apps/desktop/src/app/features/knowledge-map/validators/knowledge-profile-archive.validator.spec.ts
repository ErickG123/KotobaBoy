import { describe, expect, it } from 'vitest';
import type { KnowledgeProfileArchive } from '../models/knowledge-map.model';
import { isKnowledgeProfileArchive } from './knowledge-profile-archive.validator';

function archive(): KnowledgeProfileArchive {
  return {
    formatVersion: 1,
    profile: { id: 'profile-1', name: '日本語', createdAt: 1_700_000_000 },
    settings: {
      timezone: 'Asia/Tokyo',
      assessmentPolicy: {
        version: 'qualitative-v1',
        minimumEvidence: 3,
        recognizedThresholdMilli: 500,
        consolidatedThresholdMilli: 800,
      },
    },
    evidence: [
      {
        eventId: 'event-1',
        profileId: 'profile-1',
        item: { itemType: 'lexeme', lemma: '猫', reading: 'ねこ', senseKey: null },
        dimension: 'reading',
        eventType: 'answer',
        correct: true,
        gameSha256: null,
        dialogId: null,
        occurredAt: 1_700_000_001,
        excludedAt: null,
      },
    ],
  };
}

describe('isKnowledgeProfileArchive', () => {
  it('accepts a well-formed profile archive with Japanese text', () => {
    expect(isKnowledgeProfileArchive(archive())).toBe(true);
  });

  it('rejects malformed roots and unsupported versions', () => {
    expect(isKnowledgeProfileArchive(null)).toBe(false);
    const valid = archive();
    expect(
      isKnowledgeProfileArchive({
        formatVersion: 2,
        profile: valid.profile,
        evidence: valid.evidence,
      }),
    ).toBe(false);
  });

  it('rejects archives above the bounded event count', () => {
    const valid = archive();
    const record = valid.evidence.at(0);
    if (!record) throw new Error('fixture evidence missing');
    expect(
      isKnowledgeProfileArchive({
        ...valid,
        evidence: Array.from({ length: 10_001 }, () => record),
      }),
    ).toBe(false);
  });

  it('rejects evidence from another profile and duplicate event identifiers', () => {
    const valid = archive();
    const record = valid.evidence.at(0);
    if (!record) throw new Error('fixture evidence missing');
    expect(
      isKnowledgeProfileArchive({
        ...valid,
        evidence: [{ ...record, profileId: 'other-profile' }],
      }),
    ).toBe(false);
    expect(
      isKnowledgeProfileArchive({ ...valid, evidence: [...valid.evidence, ...valid.evidence] }),
    ).toBe(false);
  });

  it('rejects inconsistent result and provenance fields', () => {
    const valid = archive();
    const record = valid.evidence.at(0);
    if (!record) throw new Error('fixture evidence missing');
    expect(
      isKnowledgeProfileArchive({
        ...valid,
        evidence: [{ ...record, eventType: 'exposure', correct: true }],
      }),
    ).toBe(false);
    expect(
      isKnowledgeProfileArchive({
        ...valid,
        evidence: [{ ...record, dialogId: 12 }],
      }),
    ).toBe(false);
  });

  it('rejects unsupported timezones and inconsistent assessment thresholds', () => {
    const valid = archive();
    expect(
      isKnowledgeProfileArchive({
        ...valid,
        settings: { ...valid.settings, timezone: 'Mars/Olympus' },
      }),
    ).toBe(false);
    expect(
      isKnowledgeProfileArchive({
        ...valid,
        settings: {
          ...valid.settings,
          assessmentPolicy: {
            ...valid.settings?.assessmentPolicy,
            consolidatedThresholdMilli: 400,
            version: 'qualitative-custom-v1',
          },
        },
      }),
    ).toBe(false);
  });
});
