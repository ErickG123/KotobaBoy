import type { StudyCardInput } from '../../study/public-api';

export function kanjiStudyCardInput(
  profileId: string,
  literal: string,
  back: string,
  createdAt: number,
): StudyCardInput | null {
  const normalizedBack = back.trim();
  if (
    !/^[a-zA-Z0-9-]{1,64}$/.test(profileId) ||
    Array.from(literal).length !== 1 ||
    !/\p{Script=Han}/u.test(literal) ||
    normalizedBack.length === 0 ||
    Array.from(normalizedBack).length > 4_000 ||
    !Number.isSafeInteger(createdAt) ||
    createdAt <= 0
  ) {
    return null;
  }
  return {
    profileId,
    cardType: 'kanji',
    front: literal,
    back: normalizedBack,
    sourceText: null,
    gameSha256: null,
    dialogId: null,
    createdAt,
  };
}
