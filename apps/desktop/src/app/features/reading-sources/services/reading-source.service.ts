import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { ReaderAnalysis } from '../models/reading-source.model';

@Injectable({ providedIn: 'root' })
export class ReadingSourceService {
  private readonly tauri = inject(TauriBridgeService);

  async analyze(text: string): Promise<ReaderAnalysis> {
    const [tokens, grammar] = await Promise.all([
      this.tauri.invoke<ReaderAnalysis['tokens']>('analyze_japanese', { text }),
      this.tauri.invoke<{ matches: ReaderAnalysis['grammar'] }>('analyze_japanese_grammar', {
        text,
      }),
    ]);
    return { tokens, grammar: grammar.matches };
  }
}
