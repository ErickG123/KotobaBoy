import { describe, expect, it } from 'vitest';
import { identifyLocalText, normalizeReadingText } from './reading-source.util';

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
});
