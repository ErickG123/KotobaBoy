import type {
  StudyExerciseInstance,
  StudyExerciseToken,
  StudyExerciseSource,
} from '../models/study-card.model';

const BLANK = '＿＿＿';

export function isClozeCandidate(token: StudyExerciseToken): boolean {
  return Boolean(token.partOfSpeech?.startsWith('助詞')) || Boolean(token.conjugationForm?.trim());
}

export function isKanjiReadingCandidate(token: StudyExerciseToken): boolean {
  return /\p{Script=Han}/u.test(token.surface) && Boolean(token.reading?.trim());
}

function katakanaToHiragana(value: string): string {
  return [...value]
    .map((character) => {
      const codePoint = character.codePointAt(0);
      return codePoint !== undefined && codePoint >= 0x30a1 && codePoint <= 0x30f6
        ? String.fromCodePoint(codePoint - 0x60)
        : character;
    })
    .join('');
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
      version: 'kotobaboy-study-exercise-v1',
    },
  };
}

export function createKanjiReadingExercise(
  correctedText: string,
  token: StudyExerciseToken,
  source: StudyExerciseSource,
): StudyExerciseInstance {
  const start = token.startUtf16;
  const end = token.endUtf16;
  const reading = token.reading?.trim();
  if (
    !correctedText.trim() ||
    correctedText !== source.correctedText ||
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end <= start ||
    end > correctedText.length ||
    correctedText.slice(start, end) !== token.surface ||
    !isKanjiReadingCandidate(token) ||
    !reading
  ) {
    throw new Error('Não foi possível validar a leitura do kanji na frase revisada.');
  }
  const hiragana = katakanaToHiragana(reading);
  return {
    prompt: `Leia em kana: ${token.surface}`,
    target: token,
    template: {
      objective: 'kanji-reading',
      difficulty: 'unknown',
      rubric: {
        method: 'exact-nfc-trim',
        acceptedAnswers: [...new Set([reading, hiragana])],
        description:
          'Aceita a leitura local do dicionário em katakana ou sua forma hiragana equivalente.',
      },
      explanation: `Leitura fornecida pelo dicionário local (${token.dictionaryVersion}).`,
      source,
      dictionaryVersion: token.dictionaryVersion,
      version: 'kotobaboy-study-exercise-v1',
    },
  };
}

export function createListeningExercise(
  correctedText: string,
  token: StudyExerciseToken,
  source: StudyExerciseSource,
): StudyExerciseInstance {
  const readingExercise = createKanjiReadingExercise(correctedText, token, source);
  return {
    ...readingExercise,
    prompt: 'Ouça a palavra em japonês e escreva a leitura em kana.',
    template: {
      ...readingExercise.template,
      objective: 'audio-listening',
      rubric: {
        ...readingExercise.template.rubric,
        description:
          'Aceita a leitura local do dicionário em katakana ou sua forma hiragana equivalente.',
      },
      explanation: `Leitura fornecida pelo dicionário local (${token.dictionaryVersion}).`,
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
