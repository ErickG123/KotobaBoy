import type {
  StudyExerciseInstance,
  StudyExerciseToken,
  StudyExerciseSource,
  StudyGlossaryEntry,
  StudySentenceBuilderPiece,
  StudyVocabularyGlossarySnapshot,
} from '../models/study-card.model';

const BLANK = '＿＿＿';

export function isClozeCandidate(token: StudyExerciseToken): boolean {
  return Boolean(token.partOfSpeech?.startsWith('助詞')) || Boolean(token.conjugationForm?.trim());
}

export function isKanjiReadingCandidate(token: StudyExerciseToken): boolean {
  return /\p{Script=Han}/u.test(token.surface) && Boolean(token.reading?.trim());
}

export function vocabularyGlossaryEntry(
  token: StudyExerciseToken,
  entries: StudyGlossaryEntry[],
  gameSha256: string,
): StudyGlossaryEntry | null {
  return (
    entries
      .filter(
        (entry) =>
          !entry.excludeFromReview &&
          (entry.gameSha256 === null || entry.gameSha256 === gameSha256) &&
          (entry.sourceTerm === token.lemma || entry.sourceTerm === token.surface) &&
          entry.preferredTranslation.trim().length > 0,
      )
      .sort((left, right) => {
        const leftScope = left.gameSha256 === gameSha256 ? 0 : 1;
        const rightScope = right.gameSha256 === gameSha256 ? 0 : 1;
        if (leftScope !== rightScope) return leftScope - rightScope;
        const leftTerm = left.sourceTerm === token.lemma ? 0 : 1;
        const rightTerm = right.sourceTerm === token.lemma ? 0 : 1;
        return leftTerm - rightTerm;
      })[0] ?? null
  );
}

export function createVocabularyMeaningExercise(
  correctedText: string,
  token: StudyExerciseToken,
  source: StudyExerciseSource,
  glossary: StudyGlossaryEntry,
): StudyExerciseInstance {
  if (
    !correctedText.trim() ||
    correctedText !== source.correctedText ||
    !Number.isInteger(token.startUtf16) ||
    !Number.isInteger(token.endUtf16) ||
    token.startUtf16 < 0 ||
    token.endUtf16 <= token.startUtf16 ||
    token.endUtf16 > correctedText.length ||
    correctedText.slice(token.startUtf16, token.endUtf16) !== token.surface ||
    vocabularyGlossaryEntry(token, [glossary], source.gameSha256)?.id !== glossary.id
  ) {
    throw new Error('Não foi possível validar a palavra e o glossário para o exercício');
  }
  const glossarySnapshot: StudyVocabularyGlossarySnapshot = {
    id: glossary.id,
    gameSha256: glossary.gameSha256,
    sourceTerm: glossary.sourceTerm,
    preferredTranslation: glossary.preferredTranslation.trim(),
    aliases: [...new Set(glossary.aliases.map((alias) => alias.trim()).filter(Boolean))],
    excludeFromReview: glossary.excludeFromReview,
  };
  const acceptedAnswers = [
    glossarySnapshot.preferredTranslation,
    ...glossarySnapshot.aliases,
  ].filter((answer, index, answers) => answer.length > 0 && answers.indexOf(answer) === index);
  if (!acceptedAnswers.length) {
    throw new Error('Adicione uma tradução ou alias ao glossário antes de revisar esta palavra.');
  }
  return {
    prompt: `Escreva o significado salvo no glossário para: ${token.surface}`,
    target: token,
    vocabularyGlossary: glossarySnapshot,
    template: {
      objective: 'vocabulary-meaning',
      difficulty: 'unknown',
      rubric: {
        method: 'exact-nfc-trim',
        acceptedAnswers,
        description:
          'Aceita somente a tradução preferida ou um alias escrito pelo usuário no glossário local.',
      },
      explanation: 'Significado curado pelo usuário; não é uma avaliação semântica automática.',
      source,
      dictionaryVersion: token.dictionaryVersion,
      version: 'kotobaboy-study-exercise-v1',
    },
  };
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

export function createSentenceBuilderExercise(
  correctedText: string,
  tokens: StudyExerciseToken[],
  target: StudyExerciseToken,
  source: StudyExerciseSource,
): StudyExerciseInstance {
  const orderedTokens = [...tokens].sort((left, right) => left.startUtf16 - right.startUtf16);
  if (
    !correctedText.trim() ||
    Array.from(correctedText).length > 4_000 ||
    correctedText !== source.correctedText ||
    !isClozeCandidate(target) ||
    !orderedTokens.length ||
    !orderedTokens.some(
      (token) =>
        token.startUtf16 === target.startUtf16 &&
        token.endUtf16 === target.endUtf16 &&
        token.surface === target.surface &&
        token.lemma === target.lemma,
    )
  ) {
    throw new Error('NÃ£o foi possÃ­vel validar os blocos da frase revisada.');
  }

  let cursor = 0;
  const pieces: StudySentenceBuilderPiece[] = [];
  for (const token of orderedTokens) {
    if (
      !Number.isInteger(token.startUtf16) ||
      !Number.isInteger(token.endUtf16) ||
      token.startUtf16 < cursor ||
      token.endUtf16 <= token.startUtf16 ||
      token.endUtf16 > correctedText.length ||
      correctedText.slice(token.startUtf16, token.endUtf16) !== token.surface
    ) {
      throw new Error('NÃ£o foi possÃ­vel validar os blocos da frase revisada.');
    }
    if (token.startUtf16 > cursor && pieces.length) {
      pieces[pieces.length - 1].text += correctedText.slice(cursor, token.startUtf16);
    }
    const prefix = pieces.length ? '' : correctedText.slice(cursor, token.startUtf16);
    pieces.push({ id: String(token.startUtf16), text: `${prefix}${token.surface}` });
    cursor = token.endUtf16;
  }
  if (cursor < correctedText.length && pieces.length) {
    pieces[pieces.length - 1].text += correctedText.slice(cursor);
  }
  if (pieces.length < 2 || pieces.length > 120) {
    throw new Error('A frase precisa conter de 2 a 120 blocos para este exercÃ­cio.');
  }

  const shuffledPieces = deterministicShuffle(pieces, correctedText);
  return {
    prompt: 'Reordene os blocos para reconstruir a frase revisada.',
    target,
    builderPieces: shuffledPieces,
    template: {
      objective: 'sentence-builder',
      difficulty: 'unknown',
      rubric: {
        method: 'exact-nfc-trim',
        acceptedAnswers: [correctedText],
        description: 'Aceita a ordem exata da frase revisada, apÃ³s trim externo e NFC.',
      },
      explanation: 'A construÃ§Ã£o usa somente a ordem salva na frase confirmada.',
      source,
      dictionaryVersion: target.dictionaryVersion,
      version: 'kotobaboy-study-exercise-v1',
    },
  };
}

function deterministicShuffle<T extends { id: string }>(items: T[], seedText: string): T[] {
  const shuffled = [...items];
  let seed = 2_166_136_261;
  for (const character of seedText) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16_777_619) >>> 0;
  }
  const next = (): number => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4_294_967_296;
  };
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(next() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  if (shuffled.every((item, index) => item.id === items[index].id)) {
    [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
  }
  return shuffled;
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
