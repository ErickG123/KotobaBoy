import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readJpegDimensions, renderCbzAsPngPages } from './cbz-reading-source.util';

const onePixelPng = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZpXkAAAAASUVORK5CYII=',
  ),
  (character) => character.charCodeAt(0),
);

function makeCbz(files: Record<string, Uint8Array>): File {
  return new File([zipSync(files, { level: 0 })], 'manga.cbz', {
    type: 'application/vnd.comicbook+zip',
  });
}

describe('local CBZ page reader', () => {
  it('reads bounded dimensions from a JPEG frame header before decoding pixels', () => {
    const frame = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x02, 0x03, 0x01, 0x11, 0x00,
    ]);
    expect(readJpegDimensions(frame)).toEqual({ width: 2, height: 1 });
    expect(() => readJpegDimensions(new Uint8Array([0xff, 0xd8, 0xff, 0xda]))).toThrow(
      'sem dimensões válidas',
    );
  });

  it('reads PNG entries from a real stored ZIP and sorts them naturally', async () => {
    const pages = await renderCbzAsPngPages(
      makeCbz({ 'page10.png': onePixelPng, 'page2.png': onePixelPng }),
    );

    expect(pages.map((page) => page.source.displayName)).toEqual([
      'manga.cbz · page2.png',
      'manga.cbz · page10.png',
    ]);
    for (const page of pages) URL.revokeObjectURL(page.objectUrl);
  });

  it('inflates a DEFLATE-compressed page without extracting it to disk', async () => {
    const compressedArchive = new File(
      [zipSync({ 'page1.png': [onePixelPng, { level: 6 }] }, { level: 6 })],
      'compressed.cbz',
      { type: 'application/vnd.comicbook+zip' },
    );
    const pages = await renderCbzAsPngPages(compressedArchive);

    expect(pages).toHaveLength(1);
    expect(pages[0]?.bytes).toEqual(onePixelPng);
    for (const page of pages) URL.revokeObjectURL(page.objectUrl);
  });

  it('rejects path traversal in archive entry names', async () => {
    await expect(renderCbzAsPngPages(makeCbz({ '../escape.png': onePixelPng }))).rejects.toThrow(
      'caminho inseguro',
    );
  });

  it('rejects a PNG whose declared decompressed size exceeds the page limit', async () => {
    const oversizedPng = new Uint8Array(8 * 1024 * 1024 + 1);
    await expect(renderCbzAsPngPages(makeCbz({ 'huge.png': oversizedPng }))).rejects.toThrow(
      'excede 8 MiB',
    );
  });

  it('rejects cancellation before reading the archive', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      renderCbzAsPngPages(makeCbz({ 'page1.png': onePixelPng }), controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
