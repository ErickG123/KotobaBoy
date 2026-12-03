import type { DialogRecord } from './models/dialog.model';
import type { MobileHistoryTransferPackage } from '../../shared/models/mobile-history-transfer.model';

const MAX_ENTRIES = 500;
const MAX_TEXT_CHARS = 10_000;
const MAX_PACKAGE_BYTES = 2 * 1024 * 1024;

export function createMobileHistoryPackage(
  selected: Pick<DialogRecord, 'rawText' | 'correctedText'>[],
  exportedAt: Date,
): string {
  if (selected.length === 0) throw new Error('Selecione ao menos um diálogo revisado.');
  if (selected.length > MAX_ENTRIES) {
    throw new Error('Selecione até 500 diálogos por pacote mobile.');
  }
  const exportedAtIso = exportedAt.toISOString();
  const entries = selected.map((dialog) => {
    const text = (dialog.correctedText ?? dialog.rawText).trim();
    if (!text || text.length > MAX_TEXT_CHARS) {
      throw new Error('Cada diálogo precisa ter texto revisado de até 10.000 caracteres.');
    }
    return { text };
  });
  const packageContent: MobileHistoryTransferPackage = {
    schemaVersion: 1,
    format: 'kotobaboy-mobile-history',
    exportedAt: exportedAtIso,
    manifest: {
      schemaVersion: 1,
      exportedAt: exportedAtIso,
      sections: ['history'],
      includesSelectedText: true,
    },
    entries,
  };
  const json = JSON.stringify(packageContent, null, 2);
  if (new TextEncoder().encode(json).byteLength > MAX_PACKAGE_BYTES) {
    throw new Error('O pacote de histórico excede 2 MiB para transferência móvel.');
  }
  return json;
}
