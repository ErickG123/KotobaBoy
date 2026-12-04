import type { StudyCardImportItem } from '../../study/public-api';
import type {
  MobileHistoryItem,
  MobileStudyCard,
  MobileStudyState,
  MobileVocabularyItem,
} from '../models/mobile-study.model';
import {
  MAX_CARDS,
  MAX_HISTORY_ITEMS,
  MAX_PACKAGE_BYTES,
  MAX_SYNC_PACKAGE_BYTES,
} from './mobile-study.constant';
import { isNullableText, isRecord, validateMobileStudyState } from './mobile-study-validation.util';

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
  const validated = validateMobileStudyState(state);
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
  const state = validateMobileStudyState(value['state']);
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
