import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import {
  GRAMMAR_NOTE_LIMIT,
  isValidGrammarNote,
  parseGrammarNotebookImport,
} from '../utils/grammar-notebook.util';
import type {
  GrammarAnalysis,
  GrammarNote,
  GrammarNotebookImportResult,
} from '../models/grammar.model';

const NOTE_STORAGE_KEY = 'kotobaboy.grammar-notebook.v1';

@Injectable({ providedIn: 'root' })
export class GrammarService {
  private readonly tauri = inject(TauriBridgeService);

  async analyze(text: string): Promise<GrammarAnalysis> {
    if (!text.trim() || text.length > 20_000) {
      throw new Error('Informe até 20 mil caracteres de japonês para analisar.');
    }
    return this.tauri.invoke<GrammarAnalysis>('analyze_japanese_grammar', { text });
  }

  notes(): GrammarNote[] {
    try {
      const raw = globalThis.localStorage.getItem(NOTE_STORAGE_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((value): value is GrammarNote => isValidGrammarNote(value));
    } catch {
      return [];
    }
  }

  save(note: GrammarNote): void {
    const notes = this.notes().filter((stored) => stored.id !== note.id);
    if (notes.length >= GRAMMAR_NOTE_LIMIT)
      throw new Error('O caderno chegou ao limite de 2.000 anotações.');
    notes.unshift(note);
    this.write(notes);
  }

  importFromJson(rawJson: string): GrammarNotebookImportResult {
    const result = parseGrammarNotebookImport(rawJson, this.notes());
    this.write(result.mergedNotes);
    return result;
  }

  remove(id: string): void {
    this.write(this.notes().filter((note) => note.id !== id));
  }

  private write(notes: GrammarNote[]): void {
    try {
      globalThis.localStorage.setItem(NOTE_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      throw new Error('Não foi possível salvar no armazenamento local deste perfil do aplicativo.');
    }
  }
}
