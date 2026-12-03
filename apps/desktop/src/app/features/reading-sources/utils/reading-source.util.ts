import type { ReadingSource } from '../models/reading-source.model';

export const MAX_READING_TEXT_CHARS = 200_000;
export const MAX_ANALYSIS_CHUNK_CHARS = 20_000;
export const MAX_READING_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_READING_IMAGE_PIXELS = 16_000_000;

export function normalizeReadingText(text: string): string {
  return text.replace(/\r\n?/g, '\n').normalize('NFC').trim();
}

export function splitReadingText(
  text: string,
  maxCharacters = MAX_ANALYSIS_CHUNK_CHARS,
): Array<{ text: string; startUtf16: number }> {
  if (
    !Number.isInteger(maxCharacters) ||
    maxCharacters < 1 ||
    maxCharacters > MAX_ANALYSIS_CHUNK_CHARS
  ) {
    throw new Error('O tamanho do bloco excede o limite do analisador.');
  }
  const characters = Array.from(text);
  const chunks: Array<{ text: string; startUtf16: number }> = [];
  let start = 0;
  let startUtf16 = 0;
  while (start < characters.length) {
    let end = Math.min(start + maxCharacters, characters.length);
    if (end < characters.length) {
      const floor = Math.max(start + Math.floor(maxCharacters * 0.8), start + 1);
      for (let candidate = end; candidate > floor; candidate -= 1) {
        if (/[。！？!?\n]/u.test(characters[candidate - 1] ?? '')) {
          end = candidate;
          break;
        }
      }
    }
    const content = characters.slice(start, end).join('');
    chunks.push({ text: content, startUtf16 });
    startUtf16 += content.length;
    start = end;
  }
  return chunks;
}

export async function identifyLocalText(displayName: string, text: string): Promise<ReadingSource> {
  const normalized = normalizeReadingText(text);
  if (!normalized || normalized.length > MAX_READING_TEXT_CHARS) {
    throw new Error('O texto precisa ter entre 1 e 200.000 caracteres.');
  }
  const hash = await sha256(new TextEncoder().encode(normalized));
  return {
    sourceId: `text:${hash}`,
    kind: 'local-text',
    displayName: displayName.slice(0, 160),
    contentHash: hash,
    characterCount: Array.from(normalized).length,
    capabilities: { textAnalysis: true, frames: false, replay: false, ocr: false },
  };
}

export async function identifyLocalPng(
  displayName: string,
  bytes: Uint8Array,
): Promise<ReadingSource> {
  if (bytes.byteLength < 24 || bytes.byteLength > MAX_READING_IMAGE_BYTES) {
    throw new Error('A imagem precisa ter até 8 MiB e conter um PNG válido.');
  }
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((value, index) => bytes[index] === value)) {
    throw new Error('Importe uma imagem PNG.');
  }
  const dimensions = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = dimensions.getUint32(16, false);
  const height = dimensions.getUint32(20, false);
  if (width === 0 || height === 0 || width * height > MAX_READING_IMAGE_PIXELS) {
    throw new Error('A imagem excede o limite de 16 megapixels.');
  }
  const hash = await sha256(bytes);
  return {
    sourceId: `image:${hash}`,
    kind: 'local-image',
    displayName: displayName.slice(0, 160),
    contentHash: hash,
    characterCount: null,
    capabilities: { textAnalysis: true, frames: false, replay: false, ocr: true },
  };
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const stableBytes = new Uint8Array(bytes.byteLength);
  stableBytes.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', stableBytes.buffer);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join(
    '',
  );
}
