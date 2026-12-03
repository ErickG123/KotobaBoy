import { describe, expect, it } from 'vitest';
import { renderPdfAsPngPages } from './pdf-reading-source.util';

describe('local PDF reader', () => {
  it('rejects empty or too-short files before opening the PDF parser', async () => {
    await expect(renderPdfAsPngPages(new File([], 'empty.pdf'))).rejects.toThrow(
      'entre 8 bytes e 64 MiB',
    );
  });

  it('rejects cancellation before loading file contents', async () => {
    const controller = new AbortController();
    controller.abort();
    const file = new File([new Uint8Array(8)], 'cancelled.pdf');
    await expect(renderPdfAsPngPages(file, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
