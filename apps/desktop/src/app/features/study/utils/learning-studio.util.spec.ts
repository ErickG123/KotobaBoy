import { describe, expect, it } from 'vitest';
import {
  buildLearningStudioViewModel,
  revealStudioToken,
  revealStudioTranslation,
} from './learning-studio.util';

describe('learning-studio.util', () => {
  it('enforces progressive assistance visibility, preserves original text, and marks unknown JLPT provenance', () => {
    const vm = buildLearningStudioViewModel(
      {
        learnerId: 'default',
        sourceId: 'dlg-1',
        dialogueRevision: 2,
        branchId: 'main',
        assistanceMode: 'immersion',
        jlptTarget: 'N4',
      },
      {
        originalText: 'ポケモンをえらぼう',
        correctedText: null,
        tokens: [
          {
            surface: 'ポケモン',
            lemma: 'ポケモン',
            reading: 'ポケモン',
            unicodeStart: 0,
            unicodeEnd: 4,
            jlptLevel: null,
          },
          {
            surface: 'えらぼう',
            lemma: '選ぶ',
            reading: 'えらぶ',
            unicodeStart: 5,
            unicodeEnd: 9,
            jlptLevel: 'N4',
          },
        ],
        literalTranslation: 'Escolhamos um Pokémon',
        naturalTranslation: 'Vamos escolher um Pokémon',
        returnCheckpointId: 'cp-oak',
      },
    );

    expect(vm.originalText).toBe('ポケモンをえらぼう');
    expect(vm.visibleNaturalTranslation).toBeNull();
    expect(vm.tokens[0].jlptProvenance).toBe('unknown');
    expect(vm.tokens[1].jlptProvenance).toBe('verified_dataset');
    expect(vm.tokens.every((t) => !t.revealed)).toBe(true);

    const afterToken = revealStudioToken(vm, 1);
    expect(afterToken.tokens[1].revealed).toBe(true);
    expect(afterToken.tokens[0].revealed).toBe(false);

    const afterTranslation = revealStudioTranslation(afterToken);
    expect(afterTranslation.translationRevealed).toBe(true);
    expect(afterTranslation.visibleNaturalTranslation).toBe('Vamos escolher um Pokémon');
  });
});
