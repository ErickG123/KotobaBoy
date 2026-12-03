import type {
  StudyExerciseInstance,
  StudyExerciseToken,
  StudyExerciseSource,
} from '../models/study-card.model';

const BLANK = '＿＿＿';

export function isClozeCandidate(token: StudyExerciseToken): boolean {
  return Boolean(token.partOfSpeech?.startsWith('助詞')) || Boolean(token.conjugationForm?.trim());
}

export function createClozeExercise(
  correctedText: string,
  token: StudyExerciseToken,
  source: StudyExerciseSource,
): StudyExerciseInstance {
  const start = token.startUtf16;
  const end = token.endUtf16;
  if (
    !correctedText.trim() ||
    correctedText !== source.correctedText ||
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end <= start ||
    end > correctedText.length ||
    correctedText.slice(start, end) !== token.surface ||
    !isClozeCandidate(token)
  ) {
    throw new Error('Não foi possível validar o trecho da frase revisada para criar o exercício.');
  }
  const objective = token.partOfSpeech?.startsWith('助詞') ? 'particle-cloze' : 'conjugation-cloze';
  return {
    prompt: `${correctedText.slice(0, start)}${BLANK}${correctedText.slice(end)}`,
    target: token,
    template: {
      objective,
      difficulty: 'unknown',
      rubric: {
        method: 'exact-nfc-trim',
        acceptedAnswers: [token.surface],
        description:
          'Aceita apenas a forma original revisada, após trim externo e normalização Unicode NFC.',
      },
      explanation: `Complete o espaço com a forma ${token.partOfSpeech?.startsWith('助詞') ? 'da partícula' : 'conjugada'} presente na frase revisada.`,
      source,
      dictionaryVersion: token.dictionaryVersion,
      version: 'kotobaboy-cloze-v1',
    },
  };
}

export function evaluateExactClozeAnswer(
  answer: string,
  acceptedAnswers: string[],
): 'empty' | 'correct' | 'incorrect' {
  const normalized = answer.normalize('NFC').trim();
  if (!normalized) return 'empty';
  return acceptedAnswers.some((accepted) => accepted.normalize('NFC').trim() === normalized)
    ? 'correct'
    : 'incorrect';
}
