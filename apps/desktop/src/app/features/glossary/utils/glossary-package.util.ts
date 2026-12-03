import type { GlossaryEntry, GlossaryPackage } from '../models/glossary-entry.model';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEntry(value: unknown): value is GlossaryEntry {
  if (!isRecord(value)) return false;
  const scope = value['gameSha256'];
  return (
    typeof value['sourceTerm'] === 'string' &&
    value['sourceTerm'].trim().length > 0 &&
    value['sourceTerm'].length <= 64 &&
    (scope === null || (typeof scope === 'string' && /^[a-f0-9]{64}$/i.test(scope))) &&
    (value['reading'] === null || typeof value['reading'] === 'string') &&
    typeof value['preferredTranslation'] === 'string' &&
    value['preferredTranslation'].trim().length > 0 &&
    value['preferredTranslation'].length <= 128 &&
    Array.isArray(value['aliases']) &&
    value['aliases'].length <= 16 &&
    value['aliases'].every(
      (alias: unknown) =>
        typeof alias === 'string' && alias.trim().length > 0 && alias.length <= 64,
    ) &&
    (value['note'] === null || typeof value['note'] === 'string') &&
    typeof value['excludeFromReview'] === 'boolean' &&
    typeof value['id'] === 'number' &&
    typeof value['updatedAt'] === 'number'
  );
}

export function parseGlossaryPackage(value: unknown): GlossaryPackage {
  if (
    !isRecord(value) ||
    value['schemaVersion'] !== 1 ||
    !Array.isArray(value['entries']) ||
    value['entries'].length > 1_000
  ) {
    throw new Error('Arquivo de glossário inválido ou acima de 1.000 entradas.');
  }
  const entries = value['entries'];
  if (!entries.every(isEntry)) throw new Error('O arquivo contém uma entrada inválida.');
  const deduplicated = new Map<string, GlossaryEntry>();
  for (const entry of entries)
    deduplicated.set(`${entry.gameSha256 ?? 'global'}:${entry.sourceTerm}`, entry);
  return { schemaVersion: 1, entries: [...deduplicated.values()] };
}
