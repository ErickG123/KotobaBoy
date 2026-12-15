import type {
  MobileStudyMergeCardInput,
  MobileStudyMergeEventInput,
  StudyCard,
  StudyCardExportItem,
  StudyCardExportPackage,
  StudyCardImportItem,
  StudyCardType,
  StudyGrade,
} from '../models/study-card.model';
import { quoteCsvField } from '../../../shared/utils/csv-field.util';

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_CARDS = 5_000;
const CARD_TYPES: readonly StudyCardType[] = ['word', 'phrase', 'kanji', 'grammar', 'audio'];

function isStudyCardType(value: unknown): value is StudyCardType {
  return typeof value === 'string' && CARD_TYPES.some((cardType) => cardType === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readCard(value: unknown): StudyCardImportItem {
  if (!isRecord(value)) throw new Error('Um cartão importado tem formato inválido.');
  const cardType = value['cardType'];
  const front = value['front'];
  const back = value['back'];
  const sourceText = value['sourceText'];
  if (
    !isStudyCardType(cardType) ||
    typeof front !== 'string' ||
    !front.trim() ||
    front.length > 2_000 ||
    typeof back !== 'string' ||
    !back.trim() ||
    back.length > 4_000 ||
    (sourceText !== null && typeof sourceText !== 'string') ||
    (typeof sourceText === 'string' && sourceText.length > 20_000)
  ) {
    throw new Error('Um cartão importado excede os limites ou contém campos inválidos.');
  }
  return {
    cardType,
    front: front.trim(),
    back: back.trim(),
    sourceText: typeof sourceText === 'string' && sourceText.trim() ? sourceText.trim() : null,
  };
}

function exportItem(card: StudyCard): StudyCardExportItem {
  return {
    cardType: card.cardType,
    front: card.front,
    back: card.back,
    sourceText: card.sourceText,
  };
}

export function createStudyCardExport(
  cards: StudyCard[],
  exportedAt = new Date(),
  includesSourceText = false,
): StudyCardExportPackage {
  const exportedAtIso = exportedAt.toISOString();
  return {
    schemaVersion: 2,
    format: 'kotobaboy-study-cards',
    exportedAt: exportedAtIso,
    manifest: {
      schemaVersion: 1,
      exportedAt: exportedAtIso,
      sections: ['cards'],
      includesSourceText,
    },
    cards: cards.slice(0, MAX_CARDS).map((card) => {
      const item = exportItem(card);
      return includesSourceText ? item : { ...item, sourceText: null };
    }),
  };
}

export function parseStudyCardImport(json: string): StudyCardImportItem[] {
  if (new TextEncoder().encode(json).byteLength > MAX_IMPORT_BYTES) {
    throw new Error('O arquivo de cartões excede 10 MiB.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('O arquivo não contém JSON válido.');
  }
  if (
    !isRecord(parsed) ||
    parsed['format'] !== 'kotobaboy-study-cards' ||
    (parsed['schemaVersion'] !== 1 && parsed['schemaVersion'] !== 2) ||
    !Array.isArray(parsed['cards']) ||
    parsed['cards'].length === 0 ||
    parsed['cards'].length > MAX_CARDS
  ) {
    throw new Error('Formato de cartões incompatível ou limite de 5.000 cartões excedido.');
  }
  let manifestIncludesSourceText: boolean | null = null;
  if (parsed['schemaVersion'] === 2) {
    const manifest = parsed['manifest'];
    if (
      !isRecord(manifest) ||
      manifest['schemaVersion'] !== 1 ||
      typeof manifest['exportedAt'] !== 'string' ||
      !Array.isArray(manifest['sections']) ||
      manifest['sections'].length !== 1 ||
      manifest['sections'][0] !== 'cards' ||
      typeof manifest['includesSourceText'] !== 'boolean' ||
      manifest['exportedAt'] !== parsed['exportedAt']
    ) {
      throw new Error('Manifesto de transferência inválido ou incompatível.');
    }
    manifestIncludesSourceText = manifest['includesSourceText'];
  }
  const cards = parsed['cards'].map(readCard);
  if (manifestIncludesSourceText === false && cards.some((card) => card.sourceText !== null)) {
    throw new Error('O pacote declara que não inclui texto de origem, mas contém esse conteúdo.');
  }
  return cards;
}

export function studyCardsCsv(cards: StudyCard[], includeSourceText = false): string {
  const rows = [
    ['tipo', 'frente', 'verso', 'frase de origem'],
    ...cards
      .slice(0, MAX_CARDS)
      .map((card) => [
        card.cardType,
        card.front,
        card.back,
        includeSourceText ? (card.sourceText ?? '') : '',
      ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(quoteCsvField).join(',')).join('\r\n')}`;
}

export function studyCardsAnkiTsv(cards: StudyCard[]): string {
  return cards
    .slice(0, MAX_CARDS)
    .map((card) =>
      [card.front, card.back, `kotobaboy ${card.cardType}`]
        .map((field) => field.replace(/[\t\r\n]+/g, ' '))
        .join('\t'),
    )
    .join('\n');
}

export function parseMobileBackupForDesktopMerge(rawJson: string): {
  cards: MobileStudyMergeCardInput[];
  events: MobileStudyMergeEventInput[];
} {
  if (new TextEncoder().encode(rawJson).byteLength > MAX_IMPORT_BYTES) {
    throw new Error('O backup móvel excede o limite de 10 MiB.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('JSON do backup móvel inválido.');
  }
  if (
    !isRecord(parsed) ||
    parsed['schemaVersion'] !== 1 ||
    !Array.isArray(parsed['cards']) ||
    !Array.isArray(parsed['reviewEvents'])
  ) {
    throw new Error('Backup móvel inválido: esperado schemaVersion=1, cards e reviewEvents.');
  }
  const rawCards = parsed['cards'];
  const rawEvents = parsed['reviewEvents'];
  if (rawCards.length > MAX_CARDS || rawEvents.length > 20_000) {
    throw new Error('Backup móvel excede os limites de cartões ou eventos.');
  }
  const cards: MobileStudyMergeCardInput[] = rawCards.map((entry) => {
    if (!isRecord(entry) || typeof entry['id'] !== 'string' || !entry['id'].trim()) {
      throw new Error('Cartão móvel sem id válido.');
    }
    const base = readCard(entry);
    return {
      id: entry['id'],
      cardType: base.cardType,
      front: base.front,
      back: base.back,
      sourceText: base.sourceText,
    };
  });
  const events: MobileStudyMergeEventInput[] = rawEvents.map((entry) => {
    if (
      !isRecord(entry) ||
      typeof entry['id'] !== 'string' ||
      !entry['id'].trim() ||
      typeof entry['cardId'] !== 'string' ||
      !entry['cardId'].trim() ||
      (entry['parentEventId'] !== null && typeof entry['parentEventId'] !== 'string') ||
      typeof entry['grade'] !== 'number' ||
      !Number.isInteger(entry['grade']) ||
      entry['grade'] < 0 ||
      entry['grade'] > 3 ||
      typeof entry['reviewedAt'] !== 'number' ||
      !Number.isInteger(entry['reviewedAt']) ||
      entry['reviewedAt'] <= 0
    ) {
      throw new Error('Evento causal de revisão móvel inválido.');
    }
    return {
      id: entry['id'],
      cardId: entry['cardId'],
      parentEventId: entry['parentEventId'],
      grade: entry['grade'] as StudyGrade,
      reviewedAt: entry['reviewedAt'],
    };
  });
  return { cards, events };
}
