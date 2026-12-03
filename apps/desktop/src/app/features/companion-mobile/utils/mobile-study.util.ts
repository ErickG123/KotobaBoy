import type { StudyGrade, StudyCardType, StudyCardImportItem } from '../../study/public-api';
import type {
  MobileReviewEvent,
  MobileHistoryItem,
  MobileStudyCard,
  MobileStudySchedule,
  MobileStudyState,
  MobileVocabularyItem,
} from '../models/mobile-study.model';

const MAX_PACKAGE_BYTES = 2 * 1024 * 1024;
const MAX_CARDS = 1_000;
const MAX_EVENTS = 20_000;
const MAX_VOCABULARY = 2_000;
const MAX_HISTORY_ITEMS = 500;
const MAX_STORED_BYTES = 4 * 1024 * 1024;
const MAX_SYNC_PACKAGE_BYTES = 2 * 1024 * 1024;
const STATE_KEY = 'kotobaboy.mobile-study.v1';
const DEVICE_KEY = 'kotobaboy.mobile-device.v1';
const CARD_TYPES: readonly StudyCardType[] = ['word', 'phrase', 'kanji', 'grammar', 'audio'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isGrade(value: unknown): value is StudyGrade {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function isStudyCardType(value: unknown): value is StudyCardType {
  return typeof value === 'string' && CARD_TYPES.some((type) => type === value);
}

function isNullableText(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function readState(value: unknown): MobileStudyState {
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

export function createEmptyMobileStudyState(deviceId: string): MobileStudyState {
  return {
    schemaVersion: 1,
    deviceId,
    cards: [],
    reviewEvents: [],
    vocabulary: [],
    history: [],
  };
}

export function parseMobileVocabularyPackage(json: string): MobileVocabularyItem[] {
  if (new TextEncoder().encode(json).byteLength > MAX_PACKAGE_BYTES) {
    throw new Error('O pacote de vocabulário excede 2 MiB para transferência móvel.');
  }
  const value: unknown = JSON.parse(json);
  if (
    !isRecord(value) ||
    value['schemaVersion'] !== 1 ||
    value['format'] !== 'kotobaboy-mobile-vocabulary' ||
    typeof value['exportedAt'] !== 'string' ||
    !Number.isFinite(Date.parse(value['exportedAt'])) ||
    !isRecord(value['manifest']) ||
    value['manifest']['schemaVersion'] !== 1 ||
    value['manifest']['exportedAt'] !== value['exportedAt'] ||
    !Array.isArray(value['manifest']['sections']) ||
    value['manifest']['sections'].length !== 1 ||
    value['manifest']['sections'][0] !== 'vocabulary' ||
    typeof value['manifest']['includesSourceText'] !== 'boolean' ||
    !Array.isArray(value['entries']) ||
    value['entries'].length > 1_000
  ) {
    throw new Error('O pacote de vocabulário mobile tem formato inválido.');
  }
  const includeSourceText = value['manifest']['includesSourceText'];
  return value['entries'].map((entry, index): MobileVocabularyItem => {
    if (
      !isRecord(entry) ||
      typeof entry['surface'] !== 'string' ||
      entry['surface'].length === 0 ||
      entry['surface'].length > 300 ||
      !isNullableText(entry['lemma']) ||
      !isNullableText(entry['reading']) ||
      !isNullableText(entry['sourcePhrase']) ||
      (typeof entry['lemma'] === 'string' && entry['lemma'].length > 300) ||
      (typeof entry['reading'] === 'string' && entry['reading'].length > 300) ||
      (typeof entry['sourcePhrase'] === 'string' && entry['sourcePhrase'].length > 4_000) ||
      (!includeSourceText && entry['sourcePhrase'] !== null)
    ) {
      throw new Error('O pacote contém um item de vocabulário inválido.');
    }
    return {
      id: `${value['exportedAt']}:${index}`,
      surface: entry['surface'],
      lemma: entry['lemma'],
      reading: entry['reading'],
      sourcePhrase: entry['sourcePhrase'],
    };
  });
}

export function parseMobileHistoryPackage(json: string): MobileHistoryItem[] {
  if (new TextEncoder().encode(json).byteLength > MAX_PACKAGE_BYTES) {
    throw new Error('O pacote de histórico excede 2 MiB para transferência móvel.');
  }
  const value: unknown = JSON.parse(json);
  if (
    !isRecord(value) ||
    value['schemaVersion'] !== 1 ||
    value['format'] !== 'kotobaboy-mobile-history' ||
    typeof value['exportedAt'] !== 'string' ||
    !Number.isFinite(Date.parse(value['exportedAt'])) ||
    !isRecord(value['manifest']) ||
    value['manifest']['schemaVersion'] !== 1 ||
    value['manifest']['exportedAt'] !== value['exportedAt'] ||
    !Array.isArray(value['manifest']['sections']) ||
    value['manifest']['sections'].length !== 1 ||
    value['manifest']['sections'][0] !== 'history' ||
    value['manifest']['includesSelectedText'] !== true ||
    !Array.isArray(value['entries']) ||
    value['entries'].length > MAX_HISTORY_ITEMS
  ) {
    throw new Error('O pacote de histórico mobile tem formato inválido.');
  }
  return value['entries'].map((entry, index): MobileHistoryItem => {
    if (
      !isRecord(entry) ||
      typeof entry['text'] !== 'string' ||
      entry['text'].trim().length === 0 ||
      entry['text'].length > 10_000
    ) {
      throw new Error('O pacote contém um texto de histórico inválido.');
    }
    return { id: `${value['exportedAt']}:${index}`, text: entry['text'] };
  });
}

export function createMobileStudyCards(
  imported: StudyCardImportItem[],
  packageId: string,
): MobileStudyCard[] {
  if (imported.length > MAX_CARDS) {
    throw new Error('O companion aceita até 1.000 cartões por pacote.');
  }
  if (packageId.length === 0 || packageId.length > 100) {
    throw new Error('O pacote não contém uma data de exportação válida.');
  }
  return imported.map((card, index) => ({
    id: `${packageId}:${index}`,
    cardType: card.cardType,
    front: card.front,
    back: card.back,
    sourceText: card.sourceText,
    dueAt: 0,
    intervalDays: 0,
    repetitions: 0,
    easeMilli: 2_500,
    lastEventId: null,
  }));
}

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
  const local = readState(localState);
  const incoming = readState(incomingState);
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
  return readState({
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
  return readState({ ...state, vocabulary: mergeVocabulary(state.vocabulary, incoming) });
}

export function importMobileHistory(
  state: MobileStudyState,
  incoming: MobileHistoryItem[],
): MobileStudyState {
  return readState({ ...state, history: mergeHistory(state.history, incoming) });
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

export function nextMobileSchedule(
  intervalDays: number,
  repetitions: number,
  easeMilli: number,
  grade: StudyGrade,
  reviewedAt: number,
): MobileStudySchedule {
  const ease =
    grade === 0
      ? Math.max(1_300, easeMilli - 200)
      : grade === 1
        ? Math.max(1_300, easeMilli - 150)
        : grade === 3
          ? Math.min(2_800, easeMilli + 150)
          : easeMilli;
  let days: number;
  let nextRepetitions: number;
  if (grade === 0) {
    days = 0;
    nextRepetitions = 0;
  } else if (grade === 1) {
    days = repetitions === 0 ? 1 : Math.ceil(intervalDays * 1.2);
    nextRepetitions = repetitions + 1;
  } else if (grade === 2) {
    days =
      repetitions === 0
        ? 1
        : repetitions === 1
          ? 3
          : Math.max(Math.ceil((Math.max(1, intervalDays) * ease) / 1_000), intervalDays + 1);
    nextRepetitions = repetitions + 1;
  } else {
    days =
      repetitions === 0
        ? 2
        : Math.max(Math.ceil((Math.max(1, intervalDays) * ease * 1.3) / 1_000), intervalDays + 1);
    nextRepetitions = repetitions + 1;
  }
  return {
    dueAt: reviewedAt + (grade === 0 ? 600 : days * 86_400),
    intervalDays: days,
    repetitions: nextRepetitions,
    easeMilli: ease,
  };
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

export function serializeMobileStudyState(state: MobileStudyState): string {
  const json = JSON.stringify(readState(state));
  if (new TextEncoder().encode(json).byteLength > MAX_STORED_BYTES) {
    throw new Error('O armazenamento local do companion atingiu 4 MiB.');
  }
  return json;
}

export function parseMobileStudyState(json: string): MobileStudyState {
  if (new TextEncoder().encode(json).byteLength > MAX_STORED_BYTES) {
    throw new Error('Os dados locais do companion excedem 4 MiB.');
  }
  return readState(JSON.parse(json) as unknown);
}

export function createMobileStudyPackage(
  cards: MobileStudyCard[],
  exportedAt: Date,
  includeSourceText: boolean,
): string {
  const exportedAtIso = exportedAt.toISOString();
  const packageContent = {
    schemaVersion: 2,
    format: 'kotobaboy-study-cards',
    exportedAt: exportedAtIso,
    manifest: {
      schemaVersion: 1,
      exportedAt: exportedAtIso,
      sections: ['cards'],
      includesSourceText: includeSourceText,
    },
    cards: cards.slice(0, MAX_CARDS).map((card) => ({
      cardType: card.cardType,
      front: card.front,
      back: card.back,
      sourceText: includeSourceText ? card.sourceText : null,
    })),
  };
  const json = JSON.stringify(packageContent, null, 2);
  if (new TextEncoder().encode(json).byteLength > MAX_PACKAGE_BYTES) {
    throw new Error('O pacote exportado excede 2 MiB para transferência móvel.');
  }
  return json;
}

export function createMobileStudySyncPackage(
  state: MobileStudyState,
  exportedAt: Date,
  includeSourceText: boolean,
): string {
  const validated = readState(state);
  const exportedAtIso = exportedAt.toISOString();
  const packageContent = {
    schemaVersion: 1,
    format: 'kotobaboy-mobile-study-sync',
    exportedAt: exportedAtIso,
    includesSourceText: includeSourceText,
    manifest: {
      schemaVersion: 1,
      exportedAt: exportedAtIso,
      sections: ['cards', 'reviews', 'vocabulary'],
      includesSourceText: includeSourceText,
    },
    state: {
      ...validated,
      cards: validated.cards.map((card) => ({
        ...card,
        sourceText: includeSourceText ? card.sourceText : null,
      })),
      vocabulary: validated.vocabulary.map((item) => ({
        ...item,
        sourcePhrase: includeSourceText ? item.sourcePhrase : null,
      })),
      history: [],
    },
  };
  const json = JSON.stringify(packageContent, null, 2);
  if (new TextEncoder().encode(json).byteLength > MAX_SYNC_PACKAGE_BYTES) {
    throw new Error('O pacote de revisão excede 2 MiB para transferência móvel.');
  }
  return json;
}

export function parseMobileStudySyncPackage(json: string): MobileStudyState {
  if (new TextEncoder().encode(json).byteLength > MAX_SYNC_PACKAGE_BYTES) {
    throw new Error('O pacote de revisão excede 2 MiB para transferência móvel.');
  }
  const value: unknown = JSON.parse(json);
  if (
    !isRecord(value) ||
    value['schemaVersion'] !== 1 ||
    value['format'] !== 'kotobaboy-mobile-study-sync' ||
    typeof value['exportedAt'] !== 'string' ||
    !Number.isFinite(Date.parse(value['exportedAt'])) ||
    typeof value['includesSourceText'] !== 'boolean'
  ) {
    throw new Error('O pacote de revisão mobile tem formato inválido.');
  }
  if (
    value['manifest'] !== undefined &&
    (!isRecord(value['manifest']) ||
      value['manifest']['schemaVersion'] !== 1 ||
      value['manifest']['exportedAt'] !== value['exportedAt'] ||
      !Array.isArray(value['manifest']['sections']) ||
      value['manifest']['sections'].length !== 3 ||
      value['manifest']['sections'][0] !== 'cards' ||
      value['manifest']['sections'][1] !== 'reviews' ||
      value['manifest']['sections'][2] !== 'vocabulary' ||
      value['manifest']['includesSourceText'] !== value['includesSourceText'])
  ) {
    throw new Error('O manifesto do pacote de revisão mobile é inválido.');
  }
  const state = readState(value['state']);
  if (state.history.length > 0) {
    throw new Error(
      'Backup causal não pode incluir diálogos; use o pacote de histórico selecionado.',
    );
  }
  if (
    !value['includesSourceText'] &&
    (state.cards.some((card) => card.sourceText !== null) ||
      state.vocabulary.some((item) => item.sourcePhrase !== null))
  ) {
    throw new Error('O pacote contém frases de origem sem autorização explícita.');
  }
  return state;
}

export const MOBILE_STUDY_STORAGE_KEY = STATE_KEY;
export const MOBILE_DEVICE_STORAGE_KEY = DEVICE_KEY;
