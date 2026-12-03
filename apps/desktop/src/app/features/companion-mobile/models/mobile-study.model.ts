import type { StudyCardType, StudyGrade } from '../../study/public-api';

export interface MobileStudyCard {
  id: string;
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
  dueAt: number;
  intervalDays: number;
  repetitions: number;
  easeMilli: number;
  lastEventId: string | null;
}

export interface MobileReviewEvent {
  id: string;
  cardId: string;
  deviceId: string;
  parentEventId: string | null;
  grade: StudyGrade;
  reviewedAt: number;
}

export interface MobileStudyState {
  schemaVersion: 1;
  deviceId: string;
  cards: MobileStudyCard[];
  reviewEvents: MobileReviewEvent[];
  vocabulary: MobileVocabularyItem[];
  history: MobileHistoryItem[];
}

export interface MobileVocabularyItem {
  id: string;
  surface: string;
  lemma: string | null;
  reading: string | null;
  sourcePhrase: string | null;
}

export interface MobileHistoryItem {
  id: string;
  text: string;
}

export interface MobileStudySchedule {
  dueAt: number;
  intervalDays: number;
  repetitions: number;
  easeMilli: number;
}
