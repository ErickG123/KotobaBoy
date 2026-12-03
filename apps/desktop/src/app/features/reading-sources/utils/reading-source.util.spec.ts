import { describe, expect, it } from 'vitest';
import {
  identifyLocalPng,
  identifyLocalText,
  imageSelectionToPixels,
  moveImageSelection,
  normalizeReadingText,
  resizeImageSelection,
  readingEditionHash,
  selectionFromDrag,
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

describe('reading image region selection', () => {
  it('identifies a page set by ordered content hashes without storing source paths', async () => {
    const pages = ['a'.repeat(64), 'b'.repeat(64)];
    const first = await readingEditionHash(pages);
    expect(first).toMatch(/^[a-f\d]{64}$/u);
    expect(await readingEditionHash([...pages].reverse())).not.toBe(first);
    await expect(readingEditionHash([])).rejects.toThrow();
    await expect(readingEditionHash(['not-a-hash'])).rejects.toThrow();
  });

  it('normalizes pointer drags in either direction and maps them to source pixels', () => {
    const selection = selectionFromDrag(0.8, 0.75, 0.2, 0.25);
    expect(selection.left).toBeCloseTo(0.2);
    expect(selection.top).toBeCloseTo(0.25);
    expect(selection.width).toBeCloseTo(0.6);
    expect(selection.height).toBeCloseTo(0.5);
    expect(imageSelectionToPixels(selection, 1000, 800)).toEqual({
      x: 200,
      y: 200,
      width: 600,
      height: 400,
    });
  });

  it('keeps keyboard movement and resizing inside the image bounds', () => {
    const selection = { left: 0.25, top: 0.2, width: 0.5, height: 0.4 };
    expect(moveImageSelection(selection, 2, -2)).toEqual({
      ...selection,
      left: 0.5,
      top: 0,
    });
    expect(resizeImageSelection(selection, 2, 2)).toEqual({
      ...selection,
      width: 0.75,
      height: 0.8,
    });
  });

  it('rejects crops that are too small or exceed the decoded pixel limit', () => {
    expect(() =>
      imageSelectionToPixels({ left: 0.2, top: 0.2, width: 0, height: 0.1 }, 100, 100),
    ).toThrow('Selecione uma região maior');
    expect(() =>
      imageSelectionToPixels({ left: 0, top: 0, width: 1, height: 1 }, 5000, 4000),
    ).toThrow('recorte seguro');
  });
});
