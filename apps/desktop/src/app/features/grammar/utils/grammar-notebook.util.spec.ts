import { describe, expect, it } from 'vitest';
import type { GrammarNote } from '../models/grammar.model';
import { parseGrammarNotebookImport } from './grammar-notebook.util';

const sampleNote = (id: string, originalText: string): GrammarNote => ({
  id,
  patternId: 'te-oku',
  originalText,
  expandedText: 'ておく',
  reading: 'ておく',
  exampleText: '書いておく',
  annotation: 'Preparação prévia',
  favorite: false,
  createdAt: '2026-12-15T00:00:00.000Z',
  updatedAt: '2026-12-15T00:00:00.000Z',
});

describe('parseGrammarNotebookImport', () => {
  it('imports valid notes and skips existing ids or invalid entries', () => {
    const existing = [sampleNote('n1', '読んでおく')];
    const payload = JSON.stringify({
      schemaVersion: 1,
      notes: [sampleNote('n1', 'duplicada'), sampleNote('n2', '見ておく'), { invalid: true }],
    });

    const result = parseGrammarNotebookImport(payload, existing);
    expect(result.importedCount).toBe(1);
    expect(result.skippedCount).toBe(2);
    expect(result.mergedNotes.map((note) => note.id)).toEqual(['n1', 'n2']);
  });

  it('rejects unsupported schemaVersion or malformed JSON', () => {
    expect(() => parseGrammarNotebookImport('{', [])).toThrowError();
    expect(() =>
      parseGrammarNotebookImport(JSON.stringify({ schemaVersion: 2, notes: [] }), []),
    ).toThrowError();
  });
});
