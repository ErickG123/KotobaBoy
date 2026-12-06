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
  sourceText: '資料は昨日受け取りました。',
  gameSha256: 'private-rom-hash',
  dialogId: 4,
  dueAt: 200,
  intervalDays: 2,
  repetitions: 3,
  easeMilli: 2_500,
  algorithmVersion: 'kotobaboy-sm-2-4grade-v1',
  suspendedAt: null,
  archivedAt: null,
};

describe('study card export', () => {
  it('exports portable card content without local profile, ROM, or schedule identifiers', () => {
    const exported = createStudyCardExport([card], new Date('2026-12-03T00:00:00.000Z'));
    expect(exported.cards).toEqual([
      { cardType: 'phrase', front: card.front, back: card.back, sourceText: null },
    ]);
    expect(exported.manifest).toEqual({
      schemaVersion: 1,
      exportedAt: '2026-12-03T00:00:00.000Z',
      sections: ['cards'],
      includesSourceText: false,
    });
    expect(JSON.stringify(exported)).not.toContain('private-rom-hash');
    expect(JSON.stringify(exported)).not.toContain('profile-private');
    expect(JSON.stringify(exported)).not.toContain(card.sourceText);
    expect(parseStudyCardImport(JSON.stringify(exported))).toEqual(exported.cards);
  });

  it('includes source phrases only after an explicit export choice', () => {
    const exported = createStudyCardExport([card], new Date('2026-12-03T00:00:00.000Z'), true);

    expect(exported.manifest.includesSourceText).toBe(true);
    expect(exported.cards[0]?.sourceText).toBe(card.sourceText);
    expect(parseStudyCardImport(JSON.stringify(exported))).toEqual(exported.cards);
  });

  it('continues to import legacy version 1 card packages', () => {
    const legacy = {
      schemaVersion: 1,
      format: 'kotobaboy-study-cards',
      exportedAt: '2026-12-02T00:00:00.000Z',
      cards: [{ cardType: 'phrase', front: card.front, back: card.back, sourceText: null }],
    };

    expect(parseStudyCardImport(JSON.stringify(legacy))).toEqual(legacy.cards);
  });

  it('rejects invalid schema, excessive fields, and malformed JSON', () => {
    expect(() => parseStudyCardImport('{')).toThrow('JSON válido');
    expect(() => parseStudyCardImport(JSON.stringify({ schemaVersion: 2, cards: [] }))).toThrow(
      'incompatível',
    );
    const validManifest = createStudyCardExport([card]);
    const invalidManifest = {
      ...validManifest,
      manifest: { ...validManifest.manifest, sections: ['cards', 'reviews'] },
    };
    expect(() => parseStudyCardImport(JSON.stringify(invalidManifest))).toThrow('Manifesto');
    const undeclaredText = {
      ...validManifest,
      cards: [{ ...validManifest.cards[0], sourceText: card.sourceText }],
    };
    expect(() => parseStudyCardImport(JSON.stringify(undeclaredText))).toThrow(
      'declara que não inclui texto de origem',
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
    expect(csv).toContain(
      '"frase de origem"\r\n"phrase","palavra, ""exemplo""","Vou deixar preparado até amanhã.",""',
    );
    expect(studyCardsCsv([card], true)).toContain(`"${card.sourceText}"`);
    const tsv = studyCardsAnkiTsv([{ ...card, front: '語\t句', back: 'resposta\ncontinua' }]);
    expect(tsv).toBe('語 句\tresposta continua\tkotobaboy phrase');
  });
});
