import { zipSync } from 'fflate';
import type { Zippable } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readLocalEpubText } from './epub-reading-source.util';

const encoder = new TextEncoder();

function makeEpub(
  chapter = '<p>第一段。</p><p><ruby>漢字<rt>かんじ</rt></ruby>です。</p>',
  options: {
    packageXml?: string;
    containerXml?: string;
    extraFiles?: Record<string, string>;
    compressionLevel?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  } = {},
): File {
  const files: Record<string, Uint8Array> = {
    mimetype: encoder.encode('application/epub+zip'),
    'META-INF/container.xml': encoder.encode(
      options.containerXml ??
        '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>',
    ),
    'OPS/book.opf': encoder.encode(
      options.packageXml ??
        '<package><manifest><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>',
    ),
    'OPS/chapter.xhtml': encoder.encode(
      `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body>${chapter}</body></html>`,
    ),
  };
  for (const [path, content] of Object.entries(options.extraFiles ?? {})) {
    files[path] = encoder.encode(content);
  }
  const compressedFiles: Zippable = {};
  for (const [path, bytes] of Object.entries(files)) {
    compressedFiles[path] = [
      bytes,
      { level: path === 'mimetype' ? 0 : (options.compressionLevel ?? 0) },
    ];
  }
  return new File([zipSync(compressedFiles, { level: 0 })], 'study.epub', {
    type: 'application/epub+zip',
  });
}

describe('local EPUB text reader', () => {
  it('extracts spine text in order, preserving paragraph breaks and ruby readings', async () => {
    const text = await readLocalEpubText(makeEpub());

    expect(text).toBe('第一段。\n漢字（かんじ）です。');
  });

  it('reads DEFLATE-compressed chapter content through the bounded worker path', async () => {
    const text = await readLocalEpubText(
      makeEpub('<p>圧縮された本文。</p>', { compressionLevel: 6 }),
    );

    expect(text).toBe('圧縮された本文。');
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

  it('rejects invalid package metadata, missing spine targets and escaped references', async () => {
    const badManifest = makeEpub(undefined, {
      packageXml:
        '<package><manifest><item id="chapter" href="chapter.xhtml"/></manifest><spine><itemref idref="chapter"/></spine></package>',
    });
    await expect(readLocalEpubText(badManifest)).rejects.toThrow(
      'manifest EPUB contém uma referência inválida',
    );

    const missingTarget = makeEpub(undefined, {
      packageXml:
        '<package><manifest><item id="chapter" href="missing.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>',
    });
    await expect(readLocalEpubText(missingTarget)).rejects.toThrow(
      'não contém um capítulo indicado pelo spine',
    );

    const externalTarget = makeEpub(undefined, {
      packageXml:
        '<package><manifest><item id="chapter" href="https://example.invalid/chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>',
    });
    await expect(readLocalEpubText(externalTarget)).rejects.toThrow('fora do arquivo local');

    const absoluteTarget = makeEpub(undefined, {
      packageXml:
        '<package><manifest><item id="chapter" href="/OPS/chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>',
    });
    await expect(readLocalEpubText(absoluteTarget)).rejects.toThrow('fora do arquivo local');

    const escapedPackage = makeEpub(undefined, {
      containerXml:
        '<container><rootfiles><rootfile full-path="../book.opf"/></rootfiles></container>',
    });
    await expect(readLocalEpubText(escapedPackage)).rejects.toThrow('caminho inseguro');
  });

  it('rejects duplicate entry names in the ZIP central directory', async () => {
    const duplicateCandidates = makeEpub(undefined, {
      extraFiles: {
        'OPS/first.xhtml': '<html><body><p>別の章。</p></body></html>',
        'OPS/other.xhtml': '<html><body><p>別の章。</p></body></html>',
      },
    });
    const archiveBytes = new Uint8Array(await duplicateCandidates.arrayBuffer());
    const from = encoder.encode('OPS/other.xhtml');
    const to = encoder.encode('OPS/first.xhtml');
    for (let offset = 0; offset <= archiveBytes.length - from.length; offset += 1) {
      if (from.every((byte, index) => archiveBytes[offset + index] === byte)) {
        archiveBytes.set(to, offset);
        offset += from.length - 1;
      }
    }
    const duplicateArchive = new File([archiveBytes], 'duplicate.epub', {
      type: 'application/epub+zip',
    });

    await expect(readLocalEpubText(duplicateArchive)).rejects.toThrow('caminhos duplicados');
  });

  it('skips non-linear spine resources while preserving the declared reading order', async () => {
    const ordered = makeEpub(undefined, {
      packageXml:
        '<package><manifest><item id="first" href="chapter.xhtml" media-type="application/xhtml+xml"/><item id="appendix" href="appendix.xhtml" media-type="application/xhtml+xml"/><item id="last" href="last.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="last"/><itemref idref="appendix" linear="no"/><itemref idref="first"/></spine></package>',
      extraFiles: {
        'OPS/last.xhtml': '<html><body><p>最後。</p></body></html>',
        'OPS/appendix.xhtml': '<html><body><p>付録。</p></body></html>',
      },
    });

    await expect(readLocalEpubText(ordered)).resolves.toBe(
      '最後。\n\n第一段。\n漢字（かんじ）です。',
    );
  });

  it('enforces chapter and spine count limits before returning partial text', async () => {
    const largeChapter = makeEpub(`<p>${'字'.repeat(2 * 1024 * 1024)}</p>`);
    await expect(readLocalEpubText(largeChapter)).rejects.toThrow('capítulo EPUB excede 2 MiB');

    const items = Array.from(
      { length: 51 },
      (_, index) =>
        `<item id="c${index}" href="chapter.xhtml" media-type="application/xhtml+xml"/>`,
    ).join('');
    const refs = Array.from({ length: 51 }, (_, index) => `<itemref idref="c${index}"/>`).join('');
    const tooManyChapters = makeEpub(undefined, {
      packageXml: `<package><manifest>${items}</manifest><spine>${refs}</spine></package>`,
    });
    await expect(readLocalEpubText(tooManyChapters)).rejects.toThrow('excede 50 capítulos');
  });

  it('rejects cancellation before opening the archive', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(readLocalEpubText(makeEpub(), controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('cancels while parsing a bounded archive', async () => {
    const controller = new AbortController();
    const archive = makeEpub(undefined, {
      extraFiles: Object.fromEntries(
        Array.from({ length: 80 }, (_, index) => [`OPS/unused-${index}.bin`, 'x'.repeat(1024)]),
      ),
    });
    const reading = readLocalEpubText(archive, controller.signal);
    setTimeout(() => controller.abort(), 0);

    await expect(reading).rejects.toMatchObject({ name: 'AbortError' });
  });
});
