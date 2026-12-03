import { describe, expect, it } from 'vitest';
import type { MobileStudyCard, MobileStudyState } from '../models/mobile-study.model';
import {
  createEmptyMobileStudyState,
  createMobileStudyCards,
  createMobileStudyPackage,
  mergeMobileCards,
  nextMobileSchedule,
  parseMobileStudyState,
  reviewMobileCard,
  serializeMobileStudyState,
} from './mobile-study.util';

const card: MobileStudyCard = {
  id: '2026-12-03T00:00:00.000Z:0',
  cardType: 'phrase',
  front: 'これは文です。',
  back: 'Esta é uma frase.',
  sourceText: null,
  dueAt: 0,
  intervalDays: 0,
  repetitions: 0,
  easeMilli: 2_500,
  lastEventId: null,
};

function importedPackage(): MobileStudyCard[] {
  return createMobileStudyCards(
    [{ cardType: 'phrase', front: card.front, back: card.back, sourceText: null }],
    '2026-12-03T00:00:00.000Z',
  );
}

describe('mobile companion study', () => {
  it('creates and reimports the desktop card package without private IDs', () => {
    const content = createMobileStudyPackage([card], new Date('2026-12-03T00:00:00.000Z'), false);
    expect(content).not.toContain('sourceText": "');
    expect(content).not.toContain('profileId');
    expect(content).not.toContain('gameSha256');
    expect(importedPackage()).toEqual([card]);
  });

  it('merges the same transfer idempotently and rejects changed content under the same id', () => {
    const state = createEmptyMobileStudyState('device-1');
    const incoming = importedPackage();
    const merged = mergeMobileCards(state, incoming);
    expect(mergeMobileCards(merged, incoming).cards).toHaveLength(1);
    expect(
      mergeMobileCards(merged, [{ ...incoming[0]!, id: 'a-later-package' }]).cards,
    ).toHaveLength(1);
    expect(() =>
      mergeMobileCards(merged, [{ ...incoming[0]!, back: 'conteúdo divergente' }]),
    ).toThrow('conteúdo divergente');
  });

  it('matches the desktop four-grade interval schedule', () => {
    expect(nextMobileSchedule(0, 0, 2_500, 0, 100)).toEqual({
      dueAt: 700,
      intervalDays: 0,
      repetitions: 0,
      easeMilli: 2_300,
    });
    expect(nextMobileSchedule(0, 0, 2_500, 2, 100)).toEqual({
      dueAt: 86_500,
      intervalDays: 1,
      repetitions: 1,
      easeMilli: 2_500,
    });
    expect(nextMobileSchedule(3, 2, 2_500, 3, 100).intervalDays).toBe(11);
  });

  it('records idempotent review events with an explicit causal parent', () => {
    const initial: MobileStudyState = { ...createEmptyMobileStudyState('device-1'), cards: [card] };
    const first = reviewMobileCard(initial, card.id, 2, 100, 'event-1');
    expect(reviewMobileCard(first, card.id, 2, 100, 'event-1')).toBe(first);
    const second = reviewMobileCard(first, card.id, 3, 200, 'event-2');
    expect(second.reviewEvents.map((event) => event.parentEventId)).toEqual([null, 'event-1']);
    expect(() => reviewMobileCard(second, card.id, 1, 300, 'event-1')).toThrow('outro conteúdo');
    expect(parseMobileStudyState(serializeMobileStudyState(second))).toEqual(second);
  });

  it('rejects a broken local causal chain', () => {
    const invalid = {
      schemaVersion: 1,
      deviceId: 'device-1',
      cards: [{ ...card, lastEventId: 'event-1', dueAt: 86_500, intervalDays: 1, repetitions: 1 }],
      reviewEvents: [
        {
          id: 'event-1',
          cardId: card.id,
          deviceId: 'device-1',
          parentEventId: 'missing',
          grade: 2,
          reviewedAt: 100,
        },
      ],
    };
    expect(() => parseMobileStudyState(JSON.stringify(invalid))).toThrow('causalidade');
  });
});
