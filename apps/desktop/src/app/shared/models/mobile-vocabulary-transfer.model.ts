export interface MobileVocabularyTransferEntry {
  surface: string;
  lemma: string | null;
  reading: string | null;
  sourcePhrase: string | null;
}

export interface MobileVocabularyTransferManifest {
  schemaVersion: 1;
  exportedAt: string;
  sections: ['vocabulary'];
  includesSourceText: boolean;
}

export interface MobileVocabularyTransferPackage {
  schemaVersion: 1;
  format: 'kotobaboy-mobile-vocabulary';
  exportedAt: string;
  manifest: MobileVocabularyTransferManifest;
  entries: MobileVocabularyTransferEntry[];
}
