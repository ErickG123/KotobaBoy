import type { StudyGrade, StudyCardType, StudyCardImportItem } from '../../study/public-api';
import type {
  MobileReviewEvent,
  MobileStudyCard,
  MobileStudySchedule,
  MobileStudyState,
} from '../models/mobile-study.model';

const MAX_PACKAGE_BYTES = 2 * 1024 * 1024;
const MAX_CARDS = 1_000;
const MAX_EVENTS = 20_000;
const MAX_STORED_BYTES = 4 * 1024 * 1024;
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
      typeof entry['intervalDays'] !== 'number' ||
      typeof entry['repetitions'] !== 'number' ||
      typeof entry['easeMilli'] !== 'number' ||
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
      entry['deviceId'] !== value['deviceId'] ||
      (entry['parentEventId'] !== null && typeof entry['parentEventId'] !== 'string') ||
      !isGrade(entry['grade']) ||
      typeof entry['reviewedAt'] !== 'number'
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
  const eventById = new Map<string, MobileReviewEvent>();
  for (const event of reviewEvents) {
    if (eventById.has(event.id))
      throw new Error('O histórico local contém IDs de evento duplicados.');
    if (event.parentEventId) {
      const parent = eventById.get(event.parentEventId);
      if (!parent || parent.cardId !== event.cardId || parent.deviceId !== event.deviceId) {
        throw new Error('A causalidade do histórico local está inválida.');
      }
    }
    eventById.set(event.id, event);
  }
  const latestEventByCard = new Map<string, string>();
  for (const event of reviewEvents) latestEventByCard.set(event.cardId, event.id);
  for (const card of cards) {
    if ((latestEventByCard.get(card.id) ?? null) !== card.lastEventId) {
      throw new Error('O estado de revisão do cartão diverge do histórico local.');
    }
  }
  return { schemaVersion: 1, deviceId: value['deviceId'], cards, reviewEvents };
}

export function createEmptyMobileStudyState(deviceId: string): MobileStudyState {
  return { schemaVersion: 1, deviceId, cards: [], reviewEvents: [] };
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

export const MOBILE_STUDY_STORAGE_KEY = STATE_KEY;
export const MOBILE_DEVICE_STORAGE_KEY = DEVICE_KEY;
