import { describe, expect, it } from 'vitest';
import type { StudyCard } from '../models/study-card.model';
import { activeStudyCards } from './study-card-state.util';

const card = (id: number, suspendedAt: number | null, archivedAt: number | null): StudyCard => ({
  id,
  profileId: 'profile',
  cardType: 'word',
  front: '猫',
  back: 'gato',
  sourceText: null,
  gameSha256: null,
  dialogId: null,
  dueAt: 0,
  intervalDays: 0,
  repetitions: 0,
  easeMilli: 2_500,
  algorithmVersion: 'kotobaboy-sm-2-4grade-v1',
  suspendedAt,
  archivedAt,
});

describe('activeStudyCards', () => {
  it('keeps only active cards and preserves source ordering without mutation', () => {
    const active = card(1, null, null);
    const suspended = card(2, 10, null);
    const archived = card(3, null, 20);
    const cards = [active, suspended, archived];

    expect(activeStudyCards(cards)).toEqual([active]);
    expect(cards).toEqual([active, suspended, archived]);
  });
});
