import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { GrammarAnalysis, GrammarNote } from '../models/grammar.model';

const NOTE_STORAGE_KEY = 'kotobaboy.grammar-notebook.v1';
const NOTE_LIMIT = 2_000;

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
      return parsed.filter((value): value is GrammarNote => this.isGrammarNote(value));
    } catch {
      return [];
    }
  }

  save(note: GrammarNote): void {
    const notes = this.notes().filter((stored) => stored.id !== note.id);
    if (notes.length >= NOTE_LIMIT)
      throw new Error('O caderno chegou ao limite de 2.000 anotações.');
    notes.unshift(note);
    this.write(notes);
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

  private isGrammarNote(value: unknown): value is GrammarNote {
    if (typeof value !== 'object' || value === null) return false;
    const note = value as Record<string, unknown>;
    return (
      typeof note['id'] === 'string' &&
      typeof note['patternId'] === 'string' &&
      typeof note['originalText'] === 'string' &&
      typeof note['expandedText'] === 'string' &&
      typeof note['reading'] === 'string' &&
      typeof note['exampleText'] === 'string' &&
      typeof note['annotation'] === 'string' &&
      typeof note['favorite'] === 'boolean' &&
      typeof note['createdAt'] === 'string' &&
      typeof note['updatedAt'] === 'string'
    );
  }
}
