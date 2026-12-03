export interface GlossaryEntry {
  id: number;
  gameSha256: string | null;
  sourceTerm: string;
  reading: string | null;
  preferredTranslation: string;
  aliases: string[];
  note: string | null;
  excludeFromReview: boolean;
  updatedAt: number;
}

export type GlossaryEntryDraft = Omit<GlossaryEntry, 'id' | 'updatedAt'>;

export interface GlossaryPackage {
  schemaVersion: 1;
  entries: GlossaryEntry[];
}
