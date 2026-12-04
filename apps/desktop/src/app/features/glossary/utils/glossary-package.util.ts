import type { GlossaryEntry, GlossaryPackage } from '../models/glossary-entry.model';
import { quoteCsvField } from '../../../shared/utils/csv-field.util';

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

const CSV_HEADERS = [
  'gameSha256',
  'sourceTerm',
  'reading',
  'preferredTranslation',
  'aliasesJson',
  'note',
  'excludeFromReview',
] as const;

export function parseGlossaryCsv(csv: string): GlossaryPackage {
  if (new TextEncoder().encode(csv).byteLength > 1_048_576) {
    throw new Error('O arquivo deve ter no máximo 1 MiB.');
  }
  const records = parseCsvRecords(csv.replace(/^\uFEFF/, ''));
  if (records.length < 2 || records.length > 1_001) {
    throw new Error('CSV inválido ou acima de 1.000 entradas.');
  }
  if (
    records[0].length !== CSV_HEADERS.length ||
    !CSV_HEADERS.every((header, index) => records[0][index] === header)
  ) {
    throw new Error(`Cabeçalho CSV inválido. Use: ${CSV_HEADERS.join(',')}.`);
  }
  const entries: GlossaryEntry[] = records.slice(1).map((rawRecord) => {
    const record = rawRecord.map(decodeCsvCell);
    if (record.length !== CSV_HEADERS.length)
      throw new Error('O CSV contém uma linha com colunas inválidas.');
    const [gameSha256, sourceTerm, reading, preferredTranslation, aliasesJson, note, excluded] =
      record;
    let aliases: unknown;
    try {
      aliases = JSON.parse(aliasesJson);
    } catch {
      throw new Error('Uma célula aliasesJson contém JSON inválido.');
    }
    const entry = {
      id: 0,
      gameSha256: gameSha256 || null,
      sourceTerm,
      reading: reading || null,
      preferredTranslation,
      aliases,
      note: note || null,
      excludeFromReview: excluded === 'true',
      updatedAt: 0,
    };
    if ((excluded !== 'true' && excluded !== 'false') || !isEntry(entry)) {
      throw new Error('O CSV contém um termo, escopo ou alias inválido.');
    }
    return entry;
  });
  return parseGlossaryPackage({ schemaVersion: 1, entries });
}

export function serializeGlossaryCsv(entries: readonly GlossaryEntry[]): string {
  if (entries.length > 1_000 || !entries.every(isEntry)) {
    throw new Error('O glossário excede 1.000 entradas ou contém dados inválidos.');
  }
  const rows = [CSV_HEADERS.join(',')];
  for (const entry of entries) {
    rows.push(
      [
        entry.gameSha256 ?? '',
        entry.sourceTerm,
        entry.reading ?? '',
        entry.preferredTranslation,
        JSON.stringify(entry.aliases),
        entry.note ?? '',
        String(entry.excludeFromReview),
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) || value.startsWith("'") ? `'${value}` : value;
  return quoteCsvField(safe);
}

function decodeCsvCell(value: string): string {
  return /^'(?:[=+\-@']|$)/.test(value) ? value.slice(1) : value;
}

function parseCsvRecords(csv: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (quoted) {
      if (character === '"' && csv[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
      closedQuote = false;
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && csv[index + 1] === '\n') index += 1;
      row.push(field);
      if (row.some((value) => value.length > 0)) records.push(row);
      row = [];
      field = '';
      closedQuote = false;
    } else if (character === '"') {
      throw new Error('O CSV contém aspas fora de uma célula entre aspas.');
    } else {
      if (closedQuote) throw new Error('O CSV contém texto após o fechamento de uma célula.');
      field += character;
    }
  }
  if (quoted) throw new Error('O CSV termina com uma célula entre aspas incompleta.');
  row.push(field);
  if (row.some((value) => value.length > 0)) records.push(row);
  return records;
}
