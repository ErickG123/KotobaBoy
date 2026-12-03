import { describe, expect, it } from 'vitest';
import type { VocabularyItem } from '../../shared/models/vocabulary.model';
import { createMobileVocabularyPackage } from './mobile-vocabulary-export.util';

const item: VocabularyItem = {
  id: 47,
  gameSha256: 'private-game-hash',
  surface: '猫',
  lemma: '猫',
  reading: 'ねこ',
  sourcePhrase: '猫がいます。',
  createdAt: 1_796_313_600,
};

describe('mobile vocabulary transfer', () => {
  it('exports selected vocabulary without private game IDs or source text by default', () => {
    const output = createMobileVocabularyPackage(
      [item],
      new Date('2026-12-03T00:00:00.000Z'),
      false,
    );
    const packageValue: unknown = JSON.parse(output);
    expect(output).not.toContain('private-game-hash');
    expect(output).not.toContain('猫がいます。');
    expect(packageValue).toMatchObject({
      schemaVersion: 1,
      format: 'kotobaboy-mobile-vocabulary',
      manifest: { sections: ['vocabulary'], includesSourceText: false },
      entries: [{ surface: '猫', reading: 'ねこ', sourcePhrase: null }],
    });
  });

  it('includes source phrases only after the explicit opt-in', () => {
    expect(
      createMobileVocabularyPackage([item], new Date('2026-12-03T00:00:00.000Z'), true),
    ).toContain('猫がいます。');
  });

  it('bounds the item count and serialized payload', () => {
    expect(() =>
      createMobileVocabularyPackage(
        Array.from({ length: 1_001 }, () => item),
        new Date(),
        false,
      ),
    ).toThrow('1.000');
    const large = { ...item, sourcePhrase: '日'.repeat(2_000) };
    expect(() =>
      createMobileVocabularyPackage(
        Array.from({ length: 1_000 }, () => large),
        new Date(),
        true,
      ),
    ).toThrow('2 MiB');
  });
});
