import type { GrammarNote, GrammarNotebookImportResult } from '../models/grammar.model';

export const GRAMMAR_NOTE_LIMIT = 2_000;
export const GRAMMAR_IMPORT_MAX_BYTES = 2 * 1024 * 1024;

export function isValidGrammarNote(value: unknown): value is GrammarNote {
  if (typeof value !== 'object' || value === null) return false;
  const note = value as Record<string, unknown>;
  return (
    typeof note['id'] === 'string' &&
    note['id'].trim().length > 0 &&
    note['id'].length <= 128 &&
    typeof note['patternId'] === 'string' &&
    note['patternId'].length <= 128 &&
    typeof note['originalText'] === 'string' &&
    note['originalText'].length <= 2_000 &&
    typeof note['expandedText'] === 'string' &&
    note['expandedText'].length <= 2_000 &&
    typeof note['reading'] === 'string' &&
    note['reading'].length <= 2_000 &&
    typeof note['exampleText'] === 'string' &&
    note['exampleText'].length <= 2_000 &&
    typeof note['annotation'] === 'string' &&
    note['annotation'].length <= 4_000 &&
    typeof note['favorite'] === 'boolean' &&
    typeof note['createdAt'] === 'string' &&
    note['createdAt'].length <= 64 &&
    typeof note['updatedAt'] === 'string' &&
    note['updatedAt'].length <= 64
  );
}

export function parseGrammarNotebookImport(
  rawJson: string,
  existingNotes: readonly GrammarNote[],
): GrammarNotebookImportResult {
  if (new TextEncoder().encode(rawJson).byteLength > GRAMMAR_IMPORT_MAX_BYTES) {
    throw new Error('Arquivo do caderno excede o limite de 2 MiB.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('JSON do caderno de gramática inválido.');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Formato de caderno não suportado.');
  }
  const container = parsed as Record<string, unknown>;
  if (container['schemaVersion'] !== 1 || !Array.isArray(container['notes'])) {
    throw new Error('O arquivo precisa ter schemaVersion=1 e lista notes.');
  }

  const byId = new Map<string, GrammarNote>();
  for (const existing of existingNotes) {
    byId.set(existing.id, existing);
  }

  let importedCount = 0;
  let skippedCount = 0;
  for (const candidate of container['notes']) {
    if (!isValidGrammarNote(candidate)) {
      skippedCount += 1;
      continue;
    }
    if (byId.has(candidate.id)) {
      skippedCount += 1;
      continue;
    }
    if (byId.size >= GRAMMAR_NOTE_LIMIT) {
      throw new Error('Importação excederia o limite de 2.000 anotações no caderno.');
    }
    byId.set(candidate.id, candidate);
    importedCount += 1;
  }

  return {
    mergedNotes: Array.from(byId.values()),
    importedCount,
    skippedCount,
  };
}
