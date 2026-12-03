import { describe, expect, it } from 'vitest';
import { parseGlossaryPackage } from './glossary-package.util';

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
