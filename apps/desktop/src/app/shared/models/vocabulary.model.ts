export interface VocabularyItem {
  id: number;
  gameSha256: string | null;
  surface: string;
  lemma: string | null;
  reading: string | null;
  sourcePhrase: string | null;
  createdAt: number;
}
