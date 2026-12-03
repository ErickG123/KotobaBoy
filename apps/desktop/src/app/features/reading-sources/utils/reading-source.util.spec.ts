import { describe, expect, it } from 'vitest';
import {
  identifyLocalPng,
  identifyLocalText,
  normalizeReadingText,
  splitReadingText,
} from './reading-source.util';

describe('reading source identity', () => {
  it('normalizes newlines and creates a stable content identity', async () => {
    const japanese = '\u65e5\u672c\n\u8a9e';
    expect(normalizeReadingText(`  ${japanese.replace('\n', '\r\n')}  `)).toBe(japanese);
    const first = await identifyLocalText('A.txt', japanese.replace('\n', '\r\n'));
    const second = await identifyLocalText('B.txt', japanese);
    expect(first.contentHash).toBe(second.contentHash);
    expect(first.capabilities.ocr).toBe(false);
  });

  it('rejects empty and oversized text', async () => {
    await expect(identifyLocalText('empty.txt', '  ')).rejects.toThrow();
    await expect(identifyLocalText('large.txt', '\u3042'.repeat(200_001))).rejects.toThrow();
  });

  it('splits long text within analyzer limits and preserves UTF-16 offsets', () => {
    const text = `${'日'.repeat(19_999)}😀${'本'.repeat(20_001)}`;
    const chunks = splitReadingText(text, 20_000);
    expect(chunks.every((chunk) => Array.from(chunk.text).length <= 20_000)).toBe(true);
    expect(chunks.map((chunk) => chunk.text).join('')).toBe(text);
    expect(chunks[1]?.startUtf16).toBe(chunks[0]?.text.length);
    expect(chunks[1]?.startUtf16).toBe(20_001);
  });

  it('identifies bounded PNG sources without claiming text extraction', async () => {
    const pngHeader = new Uint8Array(24);
    pngHeader.set([137, 80, 78, 71, 13, 10, 26, 10]);
    const dimensions = new DataView(pngHeader.buffer);
    dimensions.setUint32(16, 1200, false);
    dimensions.setUint32(20, 900, false);
    const first = await identifyLocalPng('page.png', pngHeader);
    const second = await identifyLocalPng('copy.png', pngHeader);
    expect(first.kind).toBe('local-image');
    expect(first.contentHash).toBe(second.contentHash);
    expect(first.characterCount).toBeNull();
    expect(first.capabilities.ocr).toBe(true);
    dimensions.setUint32(16, 5000, false);
    dimensions.setUint32(20, 4000, false);
    await expect(identifyLocalPng('large.png', pngHeader)).rejects.toThrow('16 megapixels');
  });
});
