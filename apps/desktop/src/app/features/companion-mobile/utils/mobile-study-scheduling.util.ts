import type { StudyGrade } from '../../study/public-api';
import type { MobileStudySchedule } from '../models/mobile-study.model';

export function nextMobileSchedule(
  intervalDays: number,
  repetitions: number,
  easeMilli: number,
  grade: StudyGrade,
  reviewedAt: number,
): MobileStudySchedule {
  const ease =
    grade === 0
      ? Math.max(1_300, easeMilli - 200)
      : grade === 1
        ? Math.max(1_300, easeMilli - 150)
        : grade === 3
          ? Math.min(2_800, easeMilli + 150)
          : easeMilli;
  let days: number;
  let nextRepetitions: number;
  if (grade === 0) {
    days = 0;
    nextRepetitions = 0;
  } else if (grade === 1) {
    days = repetitions === 0 ? 1 : Math.ceil(intervalDays * 1.2);
    nextRepetitions = repetitions + 1;
  } else if (grade === 2) {
    days =
      repetitions === 0
        ? 1
        : repetitions === 1
          ? 3
          : Math.max(Math.ceil((Math.max(1, intervalDays) * ease) / 1_000), intervalDays + 1);
    nextRepetitions = repetitions + 1;
  } else {
    days =
      repetitions === 0
        ? 2
        : Math.max(Math.ceil((Math.max(1, intervalDays) * ease * 1.3) / 1_000), intervalDays + 1);
    nextRepetitions = repetitions + 1;
  }
  return {
    dueAt: reviewedAt + (grade === 0 ? 600 : days * 86_400),
    intervalDays: days,
    repetitions: nextRepetitions,
    easeMilli: ease,
  };
}
