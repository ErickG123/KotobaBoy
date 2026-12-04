import type { StudyGrade, StudyCardType } from '../../study/public-api';
import type {
  MobileHistoryItem,
  MobileReviewEvent,
  MobileStudyCard,
  MobileStudySchedule,
  MobileStudyState,
  MobileVocabularyItem,
} from '../models/mobile-study.model';
import { MAX_CARDS, MAX_EVENTS, MAX_HISTORY_ITEMS, MAX_VOCABULARY } from './mobile-study.constant';
import { nextMobileSchedule } from './mobile-study-scheduling.util';

const CARD_TYPES: readonly StudyCardType[] = ['word', 'phrase', 'kanji', 'grammar', 'audio'];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isGrade(value: unknown): value is StudyGrade {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function isStudyCardType(value: unknown): value is StudyCardType {
  return typeof value === 'string' && CARD_TYPES.some((type) => type === value);
}

export function isNullableText(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

export function validateMobileStudyState(value: unknown): MobileStudyState {
  if (
    !isRecord(value) ||
    value['schemaVersion'] !== 1 ||
    typeof value['deviceId'] !== 'string' ||
    value['deviceId'].length === 0 ||
    value['deviceId'].length > 128 ||
    !Array.isArray(value['cards']) ||
    value['cards'].length > MAX_CARDS ||
    !Array.isArray(value['reviewEvents']) ||
    value['reviewEvents'].length > MAX_EVENTS
  ) {
    throw new Error('Os dados locais do companion estão inválidos ou excedem os limites.');
  }
  const cards = value['cards'].map((entry): MobileStudyCard => {
    if (
      !isRecord(entry) ||
      typeof entry['id'] !== 'string' ||
      entry['id'].length === 0 ||
      entry['id'].length > 160 ||
      !isStudyCardType(entry['cardType']) ||
      typeof entry['front'] !== 'string' ||
      typeof entry['back'] !== 'string' ||
      (entry['sourceText'] !== null && typeof entry['sourceText'] !== 'string') ||
      typeof entry['dueAt'] !== 'number' ||
      !Number.isSafeInteger(entry['dueAt']) ||
      typeof entry['intervalDays'] !== 'number' ||
      !Number.isSafeInteger(entry['intervalDays']) ||
      entry['intervalDays'] < 0 ||
      typeof entry['repetitions'] !== 'number' ||
      !Number.isSafeInteger(entry['repetitions']) ||
      entry['repetitions'] < 0 ||
      typeof entry['easeMilli'] !== 'number' ||
      !Number.isSafeInteger(entry['easeMilli']) ||
      entry['easeMilli'] < 1_300 ||
      entry['easeMilli'] > 2_800 ||
      (entry['lastEventId'] !== null && typeof entry['lastEventId'] !== 'string')
    ) {
      throw new Error('Um cartão salvo no companion está inválido.');
    }
    return {
      id: entry['id'],
      cardType: entry['cardType'],
      front: entry['front'],
      back: entry['back'],
      sourceText: entry['sourceText'],
      dueAt: entry['dueAt'],
      intervalDays: entry['intervalDays'],
      repetitions: entry['repetitions'],
      easeMilli: entry['easeMilli'],
      lastEventId: entry['lastEventId'],
    };
  });
  const cardIds = new Set(cards.map((card) => card.id));
  if (cardIds.size !== cards.length) {
    throw new Error('O armazenamento local contém IDs de cartão duplicados.');
  }
  const reviewEvents = value['reviewEvents'].map((entry): MobileReviewEvent => {
    if (
      !isRecord(entry) ||
      typeof entry['id'] !== 'string' ||
      entry['id'].length === 0 ||
      entry['id'].length > 160 ||
      typeof entry['cardId'] !== 'string' ||
      !cardIds.has(entry['cardId']) ||
      typeof entry['deviceId'] !== 'string' ||
      entry['deviceId'].length === 0 ||
      entry['deviceId'].length > 128 ||
      (entry['parentEventId'] !== null && typeof entry['parentEventId'] !== 'string') ||
      !isGrade(entry['grade']) ||
      typeof entry['reviewedAt'] !== 'number' ||
      !Number.isSafeInteger(entry['reviewedAt']) ||
      entry['reviewedAt'] < 0
    ) {
      throw new Error('Um evento de revisão salvo no companion está inválido.');
    }
    return {
      id: entry['id'],
      cardId: entry['cardId'],
      deviceId: entry['deviceId'],
      parentEventId: entry['parentEventId'],
      grade: entry['grade'],
      reviewedAt: entry['reviewedAt'],
    };
  });
  const rawVocabulary = value['vocabulary'] === undefined ? [] : value['vocabulary'];
  if (!Array.isArray(rawVocabulary) || rawVocabulary.length > MAX_VOCABULARY) {
    throw new Error('O vocabulário local está inválido ou excede o limite.');
  }
  const vocabulary = rawVocabulary.map((entry): MobileVocabularyItem => {
    if (
      !isRecord(entry) ||
      typeof entry['id'] !== 'string' ||
      entry['id'].length === 0 ||
      entry['id'].length > 160 ||
      typeof entry['surface'] !== 'string' ||
      entry['surface'].length === 0 ||
      entry['surface'].length > 300 ||
      !isNullableText(entry['lemma']) ||
      !isNullableText(entry['reading']) ||
      !isNullableText(entry['sourcePhrase']) ||
      (typeof entry['lemma'] === 'string' && entry['lemma'].length > 300) ||
      (typeof entry['reading'] === 'string' && entry['reading'].length > 300) ||
      (typeof entry['sourcePhrase'] === 'string' && entry['sourcePhrase'].length > 4_000)
    ) {
      throw new Error('Um item de vocabulário salvo no companion está inválido.');
    }
    return {
      id: entry['id'],
      surface: entry['surface'],
      lemma: entry['lemma'],
      reading: entry['reading'],
      sourcePhrase: entry['sourcePhrase'],
    };
  });
  if (new Set(vocabulary.map((item) => item.id)).size !== vocabulary.length) {
    throw new Error('O vocabulário local contém IDs duplicados.');
  }
  const rawHistory = value['history'] === undefined ? [] : value['history'];
  if (!Array.isArray(rawHistory) || rawHistory.length > MAX_HISTORY_ITEMS) {
    throw new Error('O histórico selecionado está inválido ou excede o limite.');
  }
  const history = rawHistory.map((entry): MobileHistoryItem => {
    if (
      !isRecord(entry) ||
      typeof entry['id'] !== 'string' ||
      entry['id'].length === 0 ||
      entry['id'].length > 160 ||
      typeof entry['text'] !== 'string' ||
      entry['text'].trim().length === 0 ||
      entry['text'].length > 10_000
    ) {
      throw new Error('Um item de histórico selecionado está inválido.');
    }
    return { id: entry['id'], text: entry['text'] };
  });
  if (new Set(history.map((item) => item.id)).size !== history.length) {
    throw new Error('O histórico local contém IDs duplicados.');
  }
  const eventById = new Map<string, MobileReviewEvent>();
  const childrenByParent = new Map<string, MobileReviewEvent[]>();
  const eventsByCard = new Map<string, MobileReviewEvent[]>();
  for (const event of reviewEvents) {
    if (eventById.has(event.id))
      throw new Error('O histórico local contém IDs de evento duplicados.');
    eventById.set(event.id, event);
    const cardEvents = eventsByCard.get(event.cardId) ?? [];
    cardEvents.push(event);
    eventsByCard.set(event.cardId, cardEvents);
    if (event.parentEventId) {
      const children = childrenByParent.get(event.parentEventId) ?? [];
      children.push(event);
      childrenByParent.set(event.parentEventId, children);
    }
  }
  const orderedEventsByCard = new Map<string, MobileReviewEvent[]>();
  for (const event of reviewEvents) {
    if (event.parentEventId) {
      const parent = eventById.get(event.parentEventId);
      if (!parent || parent.cardId !== event.cardId) {
        throw new Error('A causalidade do histórico local está inválida.');
      }
    }
  }
  for (const card of cards) {
    const cardEvents = eventsByCard.get(card.id) ?? [];
    if (cardEvents.length === 0) {
      if (
        card.lastEventId !== null ||
        card.dueAt !== 0 ||
        card.intervalDays !== 0 ||
        card.repetitions !== 0 ||
        card.easeMilli !== 2_500
      ) {
        throw new Error('O estado de revisão do cartão diverge do histórico local.');
      }
      continue;
    }
    const roots = cardEvents.filter((event) => event.parentEventId === null);
    if (roots.length !== 1) {
      throw new Error('A causalidade do histórico local contém revisões concorrentes.');
    }
    const ordered: MobileReviewEvent[] = [];
    let cursor: MobileReviewEvent | undefined = roots[0];
    while (cursor) {
      ordered.push(cursor);
      const children: MobileReviewEvent[] = childrenByParent.get(cursor.id) ?? [];
      if (children.length > 1) {
        throw new Error('A causalidade do histórico local contém revisões concorrentes.');
      }
      cursor = children[0];
    }
    if (ordered.length !== cardEvents.length || ordered.at(-1)?.id !== card.lastEventId) {
      throw new Error('A causalidade do histórico local está inválida.');
    }
    let schedule: MobileStudySchedule = {
      dueAt: 0,
      intervalDays: 0,
      repetitions: 0,
      easeMilli: 2_500,
    };
    for (const event of ordered) {
      schedule = nextMobileSchedule(
        schedule.intervalDays,
        schedule.repetitions,
        schedule.easeMilli,
        event.grade,
        event.reviewedAt,
      );
    }
    if (
      schedule.dueAt !== card.dueAt ||
      schedule.intervalDays !== card.intervalDays ||
      schedule.repetitions !== card.repetitions ||
      schedule.easeMilli !== card.easeMilli
    ) {
      throw new Error('A agenda do cartão diverge do histórico de revisões.');
    }
    orderedEventsByCard.set(card.id, ordered);
  }
  return {
    schemaVersion: 1,
    deviceId: value['deviceId'],
    cards,
    reviewEvents: cards.flatMap((card) => orderedEventsByCard.get(card.id) ?? []),
    vocabulary,
    history,
  };
}
