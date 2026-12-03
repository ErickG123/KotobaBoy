import { Injectable, inject } from '@angular/core';
import { TauriBridgeService } from '../../../core/services/tauri-bridge.service';
import type {
  ReaderAnalysis,
  ReaderTranslation,
  ReadingCapture,
  ReadingCaptureInput,
  ReadingImageSelection,
  ReadingPosition,
  ReadingPositionInput,
  ReadingProfile,
} from '../models/reading-source.model';
import { cropLocalPng, splitReadingText } from '../utils/reading-source.util';

@Injectable({ providedIn: 'root' })
export class ReadingSourceService {
  private readonly tauri = inject(TauriBridgeService);
  readonly isDesktop = this.tauri.isDesktop;

  profiles(): Promise<ReadingProfile[]> {
    return this.tauri.invoke('list_learner_profiles');
  }

  saveCapture(capture: ReadingCaptureInput): Promise<number> {
    return this.tauri.invoke('save_reading_capture', { capture });
  }

  captures(profileId: string): Promise<ReadingCapture[]> {
    return this.tauri.invoke('list_reading_captures', { profileId, limit: 50 });
  }

  deleteCapture(profileId: string, captureId: number): Promise<boolean> {
    return this.tauri.invoke('delete_reading_capture', { profileId, captureId });
  }

  readingPosition(profileId: string, editionHash: string): Promise<ReadingPosition | null> {
    return this.tauri.invoke('get_reading_position', { profileId, editionHash });
  }

  saveReadingPosition(position: ReadingPositionInput): Promise<void> {
    return this.tauri.invoke('save_reading_position', { position });
  }

  cropPng(bytes: Uint8Array, selection: ReadingImageSelection): Promise<Uint8Array> {
    return cropLocalPng(bytes, selection);
  }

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

  translationModels(): Promise<string[]> {
    return this.tauri.invoke('local_ollama_models');
  }

  translateLocally(text: string, model: string, requestId: string): Promise<ReaderTranslation> {
    return this.tauri.invoke('translate_locally', {
      text,
      model,
      requestId,
      includeContext: false,
      includeGlossary: false,
      includeStoryContext: false,
    });
  }

  cancelTranslation(requestId: string): Promise<boolean> {
    return this.tauri.invoke('cancel_translation', { requestId });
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
