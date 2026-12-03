import { describe, expect, it } from 'vitest';
import type { MobileStudyCard, MobileStudyState } from '../models/mobile-study.model';
import {
  createEmptyMobileStudyState,
  createMobileStudyCards,
  createMobileStudyPackage,
  createMobileStudySyncPackage,
  importMobileHistory,
  importMobileVocabulary,
  mergeMobileStudyStates,
  mergeMobileCards,
  nextMobileSchedule,
  parseMobileStudySyncPackage,
  parseMobileHistoryPackage,
  parseMobileVocabularyPackage,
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

  it('exports and merges a causal review backup across devices idempotently', () => {
    const source = {
      ...createEmptyMobileStudyState('device-a'),
      cards: [card],
      vocabulary: [
        {
          id: 'vocabulary-1',
          surface: '猫',
          lemma: '猫',
          reading: 'ねこ',
          sourcePhrase: '猫がいます。',
        },
      ],
    };
    const reviewed = reviewMobileCard(source, card.id, 2, 1_796_313_600, 'event-a');
    const backup = createMobileStudySyncPackage(
      { ...reviewed, cards: reviewed.cards.map((item) => ({ ...item, sourceText: '原文' })) },
      new Date('2026-12-03T00:00:00.000Z'),
      false,
    );
    expect(backup).not.toContain('原文');
    expect(backup).not.toContain('猫がいます。');
    const imported = parseMobileStudySyncPackage(backup);
    const target = { ...createEmptyMobileStudyState('device-b'), cards: [card] };
    const merged = mergeMobileStudyStates(target, imported);
    expect(merged.deviceId).toBe('device-b');
    expect(merged.reviewEvents).toEqual(reviewed.reviewEvents);
    expect(merged.vocabulary[0]?.sourcePhrase).toBeNull();
    expect(merged.cards[0]?.lastEventId).toBe('event-a');
    expect(mergeMobileStudyStates(merged, imported)).toEqual(merged);

    const continued = reviewMobileCard(merged, card.id, 3, 1_796_313_700, 'event-b');
    const roundTrip = mergeMobileStudyStates(
      reviewed,
      parseMobileStudySyncPackage(
        createMobileStudySyncPackage(continued, new Date('2026-12-03T00:02:00.000Z'), false),
      ),
    );
    expect(roundTrip.reviewEvents.map((event) => event.id)).toEqual(['event-a', 'event-b']);
    expect(roundTrip.cards[0]?.lastEventId).toBe('event-b');
  });

  it('rejects concurrent branches before changing either input state', () => {
    const base = { ...createEmptyMobileStudyState('device-a'), cards: [card] };
    const localBranch = reviewMobileCard(base, card.id, 1, 100, 'local-event');
    const remoteBranch = reviewMobileCard(
      { ...base, deviceId: 'device-b' },
      card.id,
      3,
      200,
      'remote-event',
    );
    expect(() => mergeMobileStudyStates(localBranch, remoteBranch)).toThrow(
      'preserve os dois backups',
    );
    expect(localBranch.reviewEvents.map((event) => event.id)).toEqual(['local-event']);
    expect(remoteBranch.reviewEvents.map((event) => event.id)).toEqual(['remote-event']);
  });

  it('preserves causal order when a device clock moves backwards', () => {
    const initial = { ...createEmptyMobileStudyState('device-a'), cards: [card] };
    const first = reviewMobileCard(initial, card.id, 2, 20_000, 'event-later-clock');
    const second = reviewMobileCard(first, card.id, 3, 10_000, 'event-earlier-clock');
    const roundTrip = parseMobileStudySyncPackage(
      createMobileStudySyncPackage(second, new Date('2026-12-03T00:00:00.000Z'), false),
    );
    expect(roundTrip.reviewEvents.map((event) => event.id)).toEqual([
      'event-later-clock',
      'event-earlier-clock',
    ]);
    expect(roundTrip.cards[0]?.dueAt).toBe(10_000 + 4 * 86_400);
  });

  it('imports only a versioned vocabulary section and deduplicates it locally', () => {
    const transfer = {
      schemaVersion: 1,
      format: 'kotobaboy-mobile-vocabulary',
      exportedAt: '2026-12-03T00:00:00.000Z',
      manifest: {
        schemaVersion: 1,
        exportedAt: '2026-12-03T00:00:00.000Z',
        sections: ['vocabulary'],
        includesSourceText: false,
      },
      entries: [{ surface: '猫', lemma: '猫', reading: 'ねこ', sourcePhrase: null }],
    };
    const incoming = parseMobileVocabularyPackage(JSON.stringify(transfer));
    const state = createEmptyMobileStudyState('device-a');
    const merged = importMobileVocabulary(state, incoming);
    expect(merged.vocabulary).toEqual([
      {
        id: '2026-12-03T00:00:00.000Z:0',
        surface: '猫',
        lemma: '猫',
        reading: 'ねこ',
        sourcePhrase: null,
      },
    ]);
    expect(importMobileVocabulary(merged, incoming).vocabulary).toEqual(merged.vocabulary);
    expect(() =>
      parseMobileVocabularyPackage(
        JSON.stringify({
          ...transfer,
          entries: [{ ...transfer.entries[0], sourcePhrase: '猫がいます。' }],
        }),
      ),
    ).toThrow('item de vocabulário inválido');
  });

  it('imports selected dialogue text and keeps it out of the causal backup', () => {
    const transfer = {
      schemaVersion: 1,
      format: 'kotobaboy-mobile-history',
      exportedAt: '2026-12-03T00:00:00.000Z',
      manifest: {
        schemaVersion: 1,
        exportedAt: '2026-12-03T00:00:00.000Z',
        sections: ['history'],
        includesSelectedText: true,
      },
      entries: [{ text: '猫がいます。' }],
    };
    const incoming = parseMobileHistoryPackage(JSON.stringify(transfer));
    const state = importMobileHistory(createEmptyMobileStudyState('device-a'), incoming);
    expect(state.history).toEqual([{ id: '2026-12-03T00:00:00.000Z:0', text: '猫がいます。' }]);
    expect(importMobileHistory(state, incoming).history).toEqual(state.history);
    expect(
      createMobileStudySyncPackage(state, new Date('2026-12-03T00:01:00.000Z'), false),
    ).not.toContain('猫がいます。');
  });
});
