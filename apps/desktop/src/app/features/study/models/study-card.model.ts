export type StudyCardType = 'word' | 'phrase' | 'kanji' | 'grammar' | 'audio';
export type StudyGrade = 0 | 1 | 2 | 3;

export interface StudyCardInput {
  profileId: string;
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
  gameSha256: string | null;
  dialogId: number | null;
  createdAt: number;
}

export interface StudyCard {
  id: number;
  profileId: string;
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
  gameSha256: string | null;
  dialogId: number | null;
  dueAt: number;
  intervalDays: number;
  repetitions: number;
  easeMilli: number;
  algorithmVersion: string;
}

export interface StudySchedule {
  dueAt: number;
  intervalDays: number;
  repetitions: number;
  easeMilli: number;
  algorithmVersion: string;
}

export interface StudyCardExportItem {
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
}

export interface StudyCardExportPackage {
  schemaVersion: 1;
  format: 'kotobaboy-study-cards';
  exportedAt: string;
  cards: StudyCardExportItem[];
}

export interface StudyCardImportItem {
  cardType: StudyCardType;
  front: string;
  back: string;
  sourceText: string | null;
}
