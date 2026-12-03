import { describe, expect, it } from 'vitest';
import type { StudyCard } from '../models/study-card.model';
import {
  createStudyCardExport,
  parseStudyCardImport,
  studyCardsAnkiTsv,
  studyCardsCsv,
} from './study-export.util';

const card: StudyCard = {
  id: 1,
  profileId: 'profile-private',
  cardType: 'phrase',
  front: '明日までに準備しとく。',
  back: 'Vou deixar preparado até amanhã.',
  sourceText: '明日までに準備しとく。',
  gameSha256: 'private-rom-hash',
  dialogId: 4,
  dueAt: 200,
  intervalDays: 2,
  repetitions: 3,
  easeMilli: 2_500,
  algorithmVersion: 'kotobaboy-sm-2-4grade-v1',
};

describe('study card export', () => {
  it('exports portable card content without local profile, ROM, or schedule identifiers', () => {
    const exported = createStudyCardExport([card], new Date('2026-12-03T00:00:00.000Z'));
    expect(exported.cards).toEqual([
      { cardType: 'phrase', front: card.front, back: card.back, sourceText: card.sourceText },
    ]);
    expect(JSON.stringify(exported)).not.toContain('private-rom-hash');
    expect(JSON.stringify(exported)).not.toContain('profile-private');
    expect(parseStudyCardImport(JSON.stringify(exported))).toEqual(exported.cards);
  });

  it('rejects invalid schema, excessive fields, and malformed JSON', () => {
    expect(() => parseStudyCardImport('{')).toThrow('JSON válido');
    expect(() => parseStudyCardImport(JSON.stringify({ schemaVersion: 2, cards: [] }))).toThrow(
      'incompatível',
    );
    const invalid = createStudyCardExport([card]);
    const first = invalid.cards[0];
    if (!first) throw new Error('Fixture de exportação ausente.');
    first.front = ' '.repeat(2_001);
    expect(() => parseStudyCardImport(JSON.stringify(invalid))).toThrow('limites');
  });

  it('writes fully quoted CSV and tab-separated Anki fields without embedded row breaks', () => {
    const csv = studyCardsCsv([{ ...card, front: 'palavra, "exemplo"' }]);
    expect(csv).toContain('"palavra, ""exemplo"""');
    const tsv = studyCardsAnkiTsv([{ ...card, front: '語\t句', back: 'resposta\ncontinua' }]);
    expect(tsv).toBe('語 句\tresposta continua\tkotobaboy phrase');
  });
});
