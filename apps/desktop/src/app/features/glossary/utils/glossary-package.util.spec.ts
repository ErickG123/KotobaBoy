import { describe, expect, it } from 'vitest';
import {
  parseGlossaryCsv,
  parseGlossaryPackage,
  serializeGlossaryCsv,
} from './glossary-package.util';

const entry = {
  id: 1,
  gameSha256: null,
  sourceTerm: '王様',
  reading: 'おうさま',
  preferredTranslation: 'rei',
  aliases: ['王'],
  note: null,
  excludeFromReview: false,
  updatedAt: 0,
};

describe('parseGlossaryPackage', () => {
  it('validates package and removes duplicate scope/term entries', () => {
    const parsed = parseGlossaryPackage({
      schemaVersion: 1,
      entries: [entry, { ...entry, id: 2 }],
    });
    expect(parsed.entries).toHaveLength(1);
  });

  it('rejects malformed packages and unsafe game hashes', () => {
    expect(() => parseGlossaryPackage({ schemaVersion: 2, entries: [] })).toThrow();
    expect(() =>
      parseGlossaryPackage({ schemaVersion: 1, entries: [{ ...entry, gameSha256: '../path' }] }),
    ).toThrow();
  });
});

describe('glossary CSV interchange', () => {
  it('round trips quoted Japanese text, commas, quotes, newlines, and aliases', () => {
    const source = {
      ...entry,
      id: 12,
      sourceTerm: 'çŽ‹,ã•ã‚“',
      preferredTranslation: '“rei”\nmajestade',
      aliases: ['monarca', 'governante, regente'],
      note: '=HYPERLINK("https://example.invalid")',
      excludeFromReview: true,
    };
    const csv = serializeGlossaryCsv([source]);
    expect(csv).toContain("'=HYPERLINK");
    const parsed = parseGlossaryCsv(csv);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]).toMatchObject({
      gameSha256: null,
      sourceTerm: source.sourceTerm,
      preferredTranslation: source.preferredTranslation,
      aliases: source.aliases,
      note: source.note,
      excludeFromReview: true,
    });
  });

  it('rejects malformed quoting, columns, aliases, and oversized CSV', () => {
    expect(() => parseGlossaryCsv('a,b\n"unterminated')).toThrow();
    expect(() => parseGlossaryCsv('"a"x,b\n1,2')).toThrow();
    expect(() => parseGlossaryCsv('wrong,header\na,b')).toThrow();
    const malformedAlias =
      '\uFEFFgameSha256,sourceTerm,reading,preferredTranslation,aliasesJson,note,excludeFromReview\r\n,"çŒ«",,"gato",no-json,,false';
    expect(() => parseGlossaryCsv(malformedAlias)).toThrow();
    expect(() => parseGlossaryCsv(' '.repeat(1_048_577))).toThrow();
  });
});
