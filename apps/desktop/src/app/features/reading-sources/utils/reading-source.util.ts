import type { ReadingSource } from '../models/reading-source.model';

export const MAX_READING_TEXT_CHARS = 200_000;

export function normalizeReadingText(text: string): string {
  return text.replace(/\r\n?/g, '\n').normalize('NFC').trim();
}

export async function identifyLocalText(displayName: string, text: string): Promise<ReadingSource> {
  const normalized = normalizeReadingText(text);
  if (!normalized || normalized.length > MAX_READING_TEXT_CHARS) {
    throw new Error('O texto precisa ter entre 1 e 200.000 caracteres.');
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
  const hash = Array.from(new Uint8Array(digest), (value) =>
    value.toString(16).padStart(2, '0'),
  ).join('');
  return {
    sourceId: `text:${hash}`,
    kind: 'local-text',
    displayName: displayName.slice(0, 160),
    contentHash: hash,
    characterCount: Array.from(normalized).length,
    capabilities: { textAnalysis: true, frames: false, replay: false, ocr: false },
  };
}
