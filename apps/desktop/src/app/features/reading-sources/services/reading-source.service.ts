import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type { ReaderAnalysis } from '../models/reading-source.model';
import { splitReadingText } from '../utils/reading-source.util';

@Injectable({ providedIn: 'root' })
export class ReadingSourceService {
  private readonly tauri = inject(TauriBridgeService);
  readonly isDesktop = this.tauri.isDesktop;

  async analyze(text: string): Promise<ReaderAnalysis> {
    const tokens: ReaderAnalysis['tokens'] = [];
    const grammar: ReaderAnalysis['grammar'] = [];
    for (const chunk of splitReadingText(text)) {
      const [chunkTokens, chunkGrammar] = await Promise.all([
        this.tauri.invoke<ReaderAnalysis['tokens']>('analyze_japanese', { text: chunk.text }),
        this.tauri.invoke<{ matches: ReaderAnalysis['grammar'] }>('analyze_japanese_grammar', {
          text: chunk.text,
        }),
      ]);
      tokens.push(
        ...chunkTokens.map((token) => ({
          ...token,
          startUtf16: token.startUtf16 + chunk.startUtf16,
          endUtf16: token.endUtf16 + chunk.startUtf16,
        })),
      );
      grammar.push(...chunkGrammar.matches);
    }
    return { tokens, grammar };
  }

  recognizePng(bytes: Uint8Array): Promise<{ text: string; elapsedMs: number }> {
    return this.tauri.invoke('recognize_crop', bytes, {
      headers: { 'content-type': 'image/png' },
    });
  }

  cancelOcr(): void {
    void this.tauri.invoke('cancel_ocr').catch(() => undefined);
  }
}
