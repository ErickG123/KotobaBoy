import type { StudyCard } from '../models/study-card.model';

export function activeStudyCards(cards: StudyCard[]): StudyCard[] {
  return cards.filter((card) => card.suspendedAt === null && card.archivedAt === null);
}
