import type { StudyGrade } from '../../study/public-api';
import type {
  MobileHistoryItem,
  MobileReviewEvent,
  MobileStudyCard,
  MobileStudyState,
  MobileStudySchedule,
  MobileVocabularyItem,
} from '../models/mobile-study.model';
import { MAX_CARDS, MAX_EVENTS, MAX_HISTORY_ITEMS, MAX_VOCABULARY } from './mobile-study.constant';
import { nextMobileSchedule } from './mobile-study-scheduling.util';
import { validateMobileStudyState } from './mobile-study-validation.util';

export function mergeMobileCards(
  state: MobileStudyState,
  incoming: MobileStudyCard[],
): MobileStudyState {
  const cards = new Map(state.cards.map((card) => [card.id, card]));
  const contentIds = new Set(
    state.cards.map((card) => JSON.stringify([card.cardType, card.front, card.back])),
  );
  for (const card of incoming) {
    const existing = cards.get(card.id);
    if (
      existing &&
      (existing.cardType !== card.cardType ||
        existing.front !== card.front ||
        existing.back !== card.back)
    ) {
      throw new Error(
        'O pacote repete um cartão com conteúdo divergente; nenhum dado foi alterado.',
      );
    }
    const contentId = JSON.stringify([card.cardType, card.front, card.back]);
    if (!existing && !contentIds.has(contentId)) {
      cards.set(card.id, card);
      contentIds.add(contentId);
    }
  }
  if (cards.size > MAX_CARDS) throw new Error('O companion aceita até 1.000 cartões locais.');
  return { ...state, cards: [...cards.values()] };
}
export function mergeMobileStudyStates(
  localState: MobileStudyState,
  incomingState: MobileStudyState,
): MobileStudyState {
  const local = validateMobileStudyState(localState);
  const incoming = validateMobileStudyState(incomingState);
  const cards = new Map(local.cards.map((card) => [card.id, card]));
  for (const card of incoming.cards) {
    const existing = cards.get(card.id);
    if (
      existing &&
      (existing.cardType !== card.cardType ||
        existing.front !== card.front ||
        existing.back !== card.back)
    ) {
      throw new Error(
        'O pacote repete um cartão com conteúdo divergente; nenhum dado foi alterado.',
      );
    }
    if (!existing) {
      cards.set(card.id, card);
    } else if (existing.sourceText && card.sourceText && existing.sourceText !== card.sourceText) {
      throw new Error('O pacote repete um cartão com texto de origem divergente.');
    } else if (!existing.sourceText && card.sourceText) {
      cards.set(card.id, { ...existing, sourceText: card.sourceText });
    }
  }
  if (cards.size > MAX_CARDS) throw new Error('O companion aceita até 1.000 cartões locais.');

  const vocabulary = mergeVocabulary(local.vocabulary, incoming.vocabulary);

  const events = new Map(local.reviewEvents.map((event) => [event.id, event]));
  for (const event of incoming.reviewEvents) {
    const existing = events.get(event.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(event)) {
      throw new Error('O ID da revisão já existe com outro conteúdo.');
    }
    if (!existing) events.set(event.id, event);
  }
  if (events.size > MAX_EVENTS) throw new Error('O histórico local atingiu o limite.');

  const mergedEvents = [...events.values()];
  const eventById = new Map(mergedEvents.map((event) => [event.id, event]));
  const childrenByParent = new Map<string, MobileReviewEvent[]>();
  for (const event of mergedEvents) {
    if (event.parentEventId) {
      const parent = eventById.get(event.parentEventId);
      if (!parent || parent.cardId !== event.cardId) {
        throw new Error('O pacote contém uma revisão sem seu evento causal anterior.');
      }
      const children = childrenByParent.get(event.parentEventId) ?? [];
      children.push(event);
      childrenByParent.set(event.parentEventId, children);
    }
  }

  const mergedCards = [...cards.values()];
  const orderedMergedEvents: MobileReviewEvent[] = [];
  for (const card of mergedCards) {
    const cardEvents = mergedEvents.filter((event) => event.cardId === card.id);
    if (!cardEvents.length) continue;
    const roots = cardEvents.filter((event) => event.parentEventId === null);
    if (roots.length !== 1) {
      throw new Error(
        'Há revisões concorrentes. Nenhum dado foi salvo; preserve os dois backups e continue em um único dispositivo.',
      );
    }
    const ordered: MobileReviewEvent[] = [];
    let cursor: MobileReviewEvent | undefined = roots[0];
    while (cursor) {
      ordered.push(cursor);
      const children: MobileReviewEvent[] = childrenByParent.get(cursor.id) ?? [];
      if (children.length > 1) {
        throw new Error(
          'Há revisões concorrentes. Nenhum dado foi salvo; preserve os dois backups e continue em um único dispositivo.',
        );
      }
      cursor = children[0];
    }
    if (ordered.length !== cardEvents.length) {
      throw new Error('O pacote contém uma cadeia causal incompleta ou cíclica.');
    }
    orderedMergedEvents.push(...ordered);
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
    cards.set(card.id, { ...card, ...schedule, lastEventId: ordered.at(-1)?.id ?? null });
  }
  return validateMobileStudyState({
    schemaVersion: 1,
    deviceId: local.deviceId,
    cards: [...cards.values()],
    reviewEvents: orderedMergedEvents,
    vocabulary,
    history: mergeHistory(local.history, incoming.history),
  });
}
export function importMobileVocabulary(
  state: MobileStudyState,
  incoming: MobileVocabularyItem[],
): MobileStudyState {
  return validateMobileStudyState({
    ...state,
    vocabulary: mergeVocabulary(state.vocabulary, incoming),
  });
}
export function importMobileHistory(
  state: MobileStudyState,
  incoming: MobileHistoryItem[],
): MobileStudyState {
  return validateMobileStudyState({ ...state, history: mergeHistory(state.history, incoming) });
}
function mergeHistory(
  existingItems: MobileHistoryItem[],
  incomingItems: MobileHistoryItem[],
): MobileHistoryItem[] {
  const items = new Map(existingItems.map((item) => [item.id, item]));
  const content = new Set(existingItems.map((item) => item.text));
  for (const item of incomingItems) {
    const existing = items.get(item.id);
    if (existing && existing.text !== item.text) {
      throw new Error('O ID de histórico já existe com outro conteúdo.');
    }
    if (!existing && !content.has(item.text)) {
      items.set(item.id, item);
      content.add(item.text);
    }
  }
  if (items.size > MAX_HISTORY_ITEMS) {
    throw new Error('O companion aceita até 500 textos de histórico locais.');
  }
  return [...items.values()];
}

function mergeVocabulary(
  existingItems: MobileVocabularyItem[],
  incomingItems: MobileVocabularyItem[],
): MobileVocabularyItem[] {
  const items = new Map(existingItems.map((item) => [item.id, item]));
  const content = new Set(
    existingItems.map((item) =>
      JSON.stringify([item.surface, item.lemma, item.reading, item.sourcePhrase]),
    ),
  );
  for (const item of incomingItems) {
    const existing = items.get(item.id);
    if (
      existing &&
      (existing.surface !== item.surface ||
        existing.lemma !== item.lemma ||
        existing.reading !== item.reading ||
        (existing.sourcePhrase && item.sourcePhrase && existing.sourcePhrase !== item.sourcePhrase))
    ) {
      throw new Error('O ID de vocabulário já existe com outro conteúdo.');
    }
    const richerItem =
      existing && !existing.sourcePhrase && item.sourcePhrase
        ? { ...existing, sourcePhrase: item.sourcePhrase }
        : existing;
    if (richerItem) {
      items.set(item.id, richerItem);
      content.add(
        JSON.stringify([
          richerItem.surface,
          richerItem.lemma,
          richerItem.reading,
          richerItem.sourcePhrase,
        ]),
      );
      continue;
    }
    const contentId = JSON.stringify([item.surface, item.lemma, item.reading, item.sourcePhrase]);
    if (!content.has(contentId)) {
      items.set(item.id, item);
      content.add(contentId);
    }
  }
  if (items.size > MAX_VOCABULARY) {
    throw new Error('O companion aceita até 2.000 itens de vocabulário locais.');
  }
  return [...items.values()];
}
export function reviewMobileCard(
  state: MobileStudyState,
  cardId: string,
  grade: StudyGrade,
  reviewedAt: number,
  eventId: string,
): MobileStudyState {
  const card = state.cards.find((item) => item.id === cardId);
  if (!card) return state;
  const existingEvent = state.reviewEvents.find((event) => event.id === eventId);
  if (existingEvent) {
    if (
      existingEvent.cardId === cardId &&
      existingEvent.grade === grade &&
      existingEvent.reviewedAt === reviewedAt
    ) {
      return state;
    }
    throw new Error('O ID da revisão já existe com outro conteúdo.');
  }
  if (state.reviewEvents.length >= MAX_EVENTS)
    throw new Error('O histórico local atingiu o limite.');
  const schedule = nextMobileSchedule(
    card.intervalDays,
    card.repetitions,
    card.easeMilli,
    grade,
    reviewedAt,
  );
  const event: MobileReviewEvent = {
    id: eventId,
    cardId,
    deviceId: state.deviceId,
    parentEventId: card.lastEventId,
    grade,
    reviewedAt,
  };
  return {
    ...state,
    cards: state.cards.map((item) =>
      item.id === cardId ? { ...item, ...schedule, lastEventId: eventId } : item,
    ),
    reviewEvents: [...state.reviewEvents, event],
  };
}
