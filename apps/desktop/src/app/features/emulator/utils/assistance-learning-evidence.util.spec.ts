import { describe, expect, it } from 'vitest';
import type { JapaneseTokenSummary } from '../models/japanese-analysis.model';
import { createAssistanceLearningEvidence } from './assistance-learning-evidence.util';

const token: JapaneseTokenSummary = {
  surface: '食べました',
  dictionaryVersion: 'fixture-v1',
  startByte: 0,
  endByte: 15,
  startUtf16: 0,
  endUtf16: 5,
  lemma: '食べる',
  reading: 'たべる',
  partOfSpeech: '動詞',
  conjugationType: '五段',
  conjugationForm: '過去形',
  grammarHints: [],
  estimatedJlpt: null,
};

describe('createAssistanceLearningEvidence', () => {
  it('maps an explicitly selected reading reveal to an idempotent profile event', () => {
    const input = {
      profileId: 'profile-a',
      captureId: 'rom-hash:7',
      targetKey: 'token-2',
      gameSha256: 'a'.repeat(64),
      dialogId: 42,
      occurredAt: 1_800_000_000,
      token,
    };
    const evidence = createAssistanceLearningEvidence(input);
    expect(evidence).toEqual({
      eventId: 'assistance:rom-hash:7:token-2',
      profileId: 'profile-a',
      item: { itemType: 'lexeme', lemma: '食べる', reading: 'たべる', senseKey: null },
      dimension: 'reading',
      eventType: 'reveal',
      correct: null,
      gameSha256: 'a'.repeat(64),
      dialogId: 42,
      occurredAt: 1_800_000_000,
    });
    expect(input.token).toBe(token);
  });

  it('uses the token surface when no lemma is available and rejects missing reading', () => {
    expect(
      createAssistanceLearningEvidence({
        profileId: 'profile-a',
        captureId: 'capture',
        targetKey: 'token-0',
        gameSha256: 'b'.repeat(64),
        dialogId: null,
        occurredAt: 1_800_000_001,
        token: { ...token, lemma: null },
      })?.item.lemma,
    ).toBe('食べました');
    expect(
      createAssistanceLearningEvidence({
        profileId: 'profile-a',
        captureId: 'capture',
        targetKey: 'token-0',
        gameSha256: 'b'.repeat(64),
        dialogId: null,
        occurredAt: 1_800_000_001,
        token: { ...token, reading: null },
      }),
    ).toBeNull();
  });

  it('rejects incomplete identity or invalid timestamps', () => {
    const input = {
      profileId: 'profile-a',
      captureId: 'capture',
      targetKey: 'token-0',
      gameSha256: 'b'.repeat(64),
      dialogId: null,
      occurredAt: 1_800_000_001,
      token,
    };
    expect(createAssistanceLearningEvidence({ ...input, profileId: '' })).toBeNull();
    expect(createAssistanceLearningEvidence({ ...input, gameSha256: '' })).toBeNull();
    expect(createAssistanceLearningEvidence({ ...input, occurredAt: Number.NaN })).toBeNull();
  });
});
