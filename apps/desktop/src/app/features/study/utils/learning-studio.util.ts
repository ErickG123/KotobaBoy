import type {
  LearningStudioInput,
  LearningStudioViewModel,
  StudyWorkspaceContext,
} from '../models/learning-studio.model';

/**
 * Builds a Learning Studio view model preserving original text, Unicode spans,
 * JLPT provenance, and progressive assistance visibility rules.
 */
export function buildLearningStudioViewModel(
  context: StudyWorkspaceContext,
  input: LearningStudioInput,
): LearningStudioViewModel {
  const autoRevealTokens = context.assistanceMode === 'study' || context.assistanceMode === 'assisted';
  const autoRevealTranslation = context.assistanceMode === 'study';

  return {
    context,
    originalText: input.originalText,
    correctedText: input.correctedText,
    tokens: input.tokens.map((token) => ({
      ...token,
      jlptProvenance: token.jlptLevel ? 'verified_dataset' : 'unknown',
      revealed: autoRevealTokens,
    })),
    visibleLiteralTranslation: autoRevealTranslation ? input.literalTranslation : null,
    visibleNaturalTranslation: autoRevealTranslation ? input.naturalTranslation : null,
    hiddenLiteralTranslation: input.literalTranslation,
    hiddenNaturalTranslation: input.naturalTranslation,
    translationRevealed: autoRevealTranslation,
    returnCheckpointId: input.returnCheckpointId,
  };
}

/** Reveals a single token's reading/JLPT info without altering original text or other tokens. */
export function revealStudioToken(
  vm: LearningStudioViewModel,
  tokenIndex: number,
): LearningStudioViewModel {
  if (tokenIndex < 0 || tokenIndex >= vm.tokens.length) return vm;
  return {
    ...vm,
    tokens: vm.tokens.map((token, idx) => (idx === tokenIndex ? { ...token, revealed: true } : token)),
  };
}

/** Reveals literal and natural translations explicitly on learner request. */
export function revealStudioTranslation(vm: LearningStudioViewModel): LearningStudioViewModel {
  return {
    ...vm,
    visibleLiteralTranslation: vm.hiddenLiteralTranslation,
    visibleNaturalTranslation: vm.hiddenNaturalTranslation,
    translationRevealed: true,
  };
}
