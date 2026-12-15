import { expect, test } from '../../../fixtures/local-rom.fixture';

test.describe('FireRed (Local ROM) — Pipeline Linguístico Real e Persistência Isolada', () => {
  test(
    'deve executar NLP/dicionário/gramática reais no backend Rust e persistir vocabulário isolado vinculado à ROM',
    { tag: ['@local-rom', '@learning', '@persistence', '@desktop'] },
    async ({ localRomSession }) => {
      const { header, runner } = localRomSession;

      const sentence = 'まだ冒険は終わっていない。';
      const tokens = await runner.invoke<Array<{ surface: string; baseForm?: string }>>(
        'analyze_japanese',
        { text: sentence },
      );
      expect(Array.isArray(tokens)).toBe(true);
      expect(tokens.length).toBeGreaterThan(0);

      const grammar = await runner.invoke<{ matches?: unknown[] }>('analyze_japanese_grammar', {
        text: sentence,
      });
      expect(grammar).toBeDefined();

      const dictEntries = await runner.invoke<unknown[]>('lookup_japanese_word', {
        term: '冒険',
      });
      expect(Array.isArray(dictEntries)).toBe(true);

      const langRelease = await runner.invoke<string | null>('language_data_release');
      if (langRelease) {
        const kanji = await runner.invoke<unknown>('lookup_kanji', { literal: '冒' });
        expect(kanji).not.toBeNull();
      }

      // Persiste vocabulário vinculado ao SHA-256 da ROM no banco isolado.
      await runner.invoke('save_vocabulary', {
        gameSha256: header.sha256,
        surface: '冒険',
        lemma: '冒険',
        reading: 'ぼうけん',
        sourcePhrase: sentence,
        sourceDialogId: null,
      });

      const saved = await runner.invoke<Array<{ surface: string; gameSha256: string | null }>>(
        'list_vocabulary',
      );
      expect(saved).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            surface: '冒険',
            gameSha256: header.sha256,
          }),
        ]),
      );
    },
  );
});
