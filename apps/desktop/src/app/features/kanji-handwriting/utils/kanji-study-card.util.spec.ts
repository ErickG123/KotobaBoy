import { describe, expect, it } from 'vitest';
import { kanjiStudyCardInput } from './kanji-study-card.util';

describe('kanjiStudyCardInput', () => {
  it('creates a profile-scoped kanji card from the confirmed manual back', () => {
    expect(kanjiStudyCardInput('learner-1', '日', '  sol · にち  ', 100)).toEqual({
      profileId: 'learner-1',
      cardType: 'kanji',
      front: '日',
      back: 'sol · にち',
      sourceText: null,
      gameSha256: null,
      dialogId: null,
      createdAt: 100,
    });
  });

  it('rejects missing or invalid data without creating a partial card', () => {
    expect(kanjiStudyCardInput('learner-1', '日', '  ', 100)).toBeNull();
    expect(kanjiStudyCardInput('learner-1', 'abc', 'answer', 100)).toBeNull();
    expect(kanjiStudyCardInput('bad/id', '日', 'answer', 100)).toBeNull();
    expect(kanjiStudyCardInput('learner-1', '日', 'answer', Number.NaN)).toBeNull();
  });
});
