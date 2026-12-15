import type {
  ExtractionCandidate,
  ExtractionResolution,
} from '../models/hybrid-extraction.model';

export function resolveExtractionCandidates(
  candidates: ExtractionCandidate[],
): ExtractionResolution {
  if (candidates.length === 0) {
    return {
      candidates,
      chosenId: null,
      rationale: 'Nenhum candidato extraído.',
      fallbackReason: 'Sem candidatos disponíveis.',
    };
  }
  if (candidates.length === 1) {
    return {
      candidates,
      chosenId: candidates[0]?.id ?? null,
      rationale: 'Candidato único selecionado.',
      fallbackReason: null,
    };
  }
  const first = candidates[0]?.normalized;
  if (candidates.every((c) => c.normalized === first)) {
    return {
      candidates,
      chosenId: candidates[0]?.id ?? null,
      rationale: 'Todos os métodos convergem para o mesmo texto.',
      fallbackReason: null,
    };
  }
  const ocr = candidates.find((c) => c.method === 'ocr');
  return {
    candidates,
    chosenId: null,
    rationale: 'Divergência entre métodos; revisão manual recomendada sem auto-seleção.',
    fallbackReason: ocr ? `Fallback OCR disponível: ${ocr.id}` : null,
  };
}
