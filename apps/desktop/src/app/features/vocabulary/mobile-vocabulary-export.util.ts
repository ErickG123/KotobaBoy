import type { VocabularyItem } from '../../shared/models/vocabulary.model';
import type {
  MobileVocabularyTransferEntry,
  MobileVocabularyTransferPackage,
} from '../../shared/models/mobile-vocabulary-transfer.model';

const MAX_ENTRIES = 1_000;
const MAX_PACKAGE_BYTES = 2 * 1024 * 1024;

export function createMobileVocabularyPackage(
  items: VocabularyItem[],
  exportedAt: Date,
  includeSourceText: boolean,
): string {
  if (items.length > MAX_ENTRIES) {
    throw new Error('Filtre o vocabulário para exportar até 1.000 itens por pacote.');
  }
  const exportedAtIso = exportedAt.toISOString();
  const entries: MobileVocabularyTransferEntry[] = items.map((item) => ({
    surface: item.surface,
    lemma: item.lemma,
    reading: item.reading,
    sourcePhrase: includeSourceText ? item.sourcePhrase : null,
  }));
  const packageContent: MobileVocabularyTransferPackage = {
    schemaVersion: 1,
    format: 'kotobaboy-mobile-vocabulary',
    exportedAt: exportedAtIso,
    manifest: {
      schemaVersion: 1,
      exportedAt: exportedAtIso,
      sections: ['vocabulary'],
      includesSourceText: includeSourceText,
    },
    entries,
  };
  const json = JSON.stringify(packageContent, null, 2);
  if (new TextEncoder().encode(json).byteLength > MAX_PACKAGE_BYTES) {
    throw new Error('O pacote de vocabulário excede 2 MiB para transferência móvel.');
  }
  return json;
}
