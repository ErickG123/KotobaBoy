import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readLocalEpubText } from './epub-reading-source.util';

const encoder = new TextEncoder();

function makeEpub(chapter = '<p>第一段。</p><p><ruby>漢字<rt>かんじ</rt></ruby>です。</p>'): File {
  const files: Record<string, Uint8Array> = {
    mimetype: encoder.encode('application/epub+zip'),
    'META-INF/container.xml': encoder.encode(
      '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>',
    ),
    'OPS/book.opf': encoder.encode(
      '<package><manifest><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>',
    ),
    'OPS/chapter.xhtml': encoder.encode(
      `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body>${chapter}</body></html>`,
    ),
  };
  return new File([zipSync(files, { level: 0 })], 'study.epub', { type: 'application/epub+zip' });
}

describe('local EPUB text reader', () => {
  it('extracts spine text in order, preserving paragraph breaks and ruby readings', async () => {
    const text = await readLocalEpubText(makeEpub());

    expect(text).toBe('第一段。\n漢字（かんじ）です。');
  });

  it('ignores script/style and does not load external chapter resources', async () => {
    const text = await readLocalEpubText(
      makeEpub(
        '<p>本文。</p><script>外部へ送る</script><style>隠す</style><img src="https://example.invalid/pixel" alt="外部画像"/>',
      ),
    );

    expect(text).toBe('本文。');
  });

  it('rejects invalid package XML and unsafe archive paths', async () => {
    await expect(readLocalEpubText(makeEpub('<!DOCTYPE html><p>不正</p>'))).rejects.toThrow(
      'declarações XML não aceitas',
    );
    const traversal = new File(
      [
        zipSync(
          {
            mimetype: encoder.encode('application/epub+zip'),
            '../escape': encoder.encode('x'),
          },
          { level: 0 },
        ),
      ],
      'unsafe.epub',
    );
    await expect(readLocalEpubText(traversal)).rejects.toThrow('caminho inseguro');
  });

  it('rejects cancellation before opening the archive', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(readLocalEpubText(makeEpub(), controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
