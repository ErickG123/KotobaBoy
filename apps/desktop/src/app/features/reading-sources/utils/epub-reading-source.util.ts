import {
  MAX_READING_TEXT_CHARS,
  normalizeReadingText,
  normalizeSafeArchivePath,
} from './reading-source.util';
import {
  openStreamingLocalZip,
  readZipEntryBytes,
  type SafeZipArchive,
  type SafeZipEntry,
} from './streaming-zip-reader.util';

const MAX_EPUB_ARCHIVE_BYTES = 64 * 1024 * 1024;
const MAX_EPUB_ENTRIES = 2_000;
const MAX_EPUB_CONTROL_FILE_BYTES = 1024 * 1024;
const MAX_EPUB_CHAPTER_BYTES = 2 * 1024 * 1024;
const MAX_EPUB_SPINE_ITEMS = 50;
const MAX_EPUB_SPINE_BYTES = 32 * 1024 * 1024;
const EPUB_VIRTUAL_ORIGIN = 'https://epub.local.invalid';

export async function readLocalEpubText(file: File, signal?: AbortSignal): Promise<string> {
  const archive = await openStreamingLocalZip(
    file,
    { maxBytes: MAX_EPUB_ARCHIVE_BYTES, maxEntries: MAX_EPUB_ENTRIES },
    signal,
  );
  try {
    return await readEpubArchiveText(archive, signal);
  } finally {
    archive.dispose();
  }
}

async function readEpubArchiveText(archive: SafeZipArchive, signal?: AbortSignal): Promise<string> {
  if (archive.entries[0]?.path !== 'mimetype' || archive.entries[0].compression !== 0) {
    throw new Error('O EPUB precisa começar com a entrada mimetype sem compressão.');
  }
  const entries = new Map<string, SafeZipEntry>();
  for (const entry of archive.entries) {
    if (entries.has(entry.path)) throw new Error('O EPUB contém caminhos duplicados.');
    entries.set(entry.path, entry);
  }
  const mimeType = decodeUtf8(await readRequiredEntry(entries, 'mimetype', 64, signal));
  if (mimeType.trim() !== 'application/epub+zip') {
    throw new Error('O arquivo compactado não declara o tipo EPUB.');
  }

  const containerBytes = await readRequiredEntry(
    entries,
    'META-INF/container.xml',
    MAX_EPUB_CONTROL_FILE_BYTES,
    signal,
  );
  const container = parseSafeXml(containerBytes, 'container.xml');
  const rootFile = container.getElementsByTagNameNS('*', 'rootfile').item(0);
  const packagePath = rootFile?.getAttribute('full-path');
  if (!packagePath) throw new Error('O EPUB não informa o arquivo OPF principal.');
  const safePackagePath = normalizeSafeArchivePath(packagePath);

  const packageBytes = await readRequiredEntry(
    entries,
    safePackagePath,
    MAX_EPUB_CONTROL_FILE_BYTES,
    signal,
  );
  const packageDocument = parseSafeXml(packageBytes, 'pacote OPF');
  const manifest = packageDocument.getElementsByTagNameNS('*', 'manifest').item(0);
  const spine = packageDocument.getElementsByTagNameNS('*', 'spine').item(0);
  if (!manifest || !spine) throw new Error('O EPUB não contém manifest e spine válidos.');

  const manifestItems = new Map<string, { path: string; mediaType: string }>();
  for (const item of Array.from(manifest.getElementsByTagNameNS('*', 'item'))) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    const mediaType = item.getAttribute('media-type');
    if (!id || !href || !mediaType || manifestItems.has(id)) {
      throw new Error('O manifest EPUB contém uma referência inválida.');
    }
    manifestItems.set(id, { path: resolveEpubPath(safePackagePath, href), mediaType });
  }

  const spineItems: SafeZipEntry[] = [];
  let totalSpineBytes = 0;
  for (const itemRef of Array.from(spine.getElementsByTagNameNS('*', 'itemref'))) {
    const idRef = itemRef.getAttribute('idref');
    const item = idRef ? manifestItems.get(idRef) : undefined;
    if (!item || !/^application\/(?:xhtml\+xml|xhtml)$/iu.test(item.mediaType)) {
      throw new Error('A ordem de leitura EPUB referencia um capítulo inválido.');
    }
    if (itemRef.getAttribute('linear')?.toLowerCase() === 'no') continue;
    const entry = entries.get(item.path);
    if (!entry) throw new Error('O EPUB não contém um capítulo indicado pelo spine.');
    if (entry.originalBytes !== null) {
      if (entry.originalBytes > MAX_EPUB_CHAPTER_BYTES) {
        throw new Error('Um capítulo EPUB excede 2 MiB descompactados.');
      }
      totalSpineBytes += entry.originalBytes;
      if (totalSpineBytes > MAX_EPUB_SPINE_BYTES) {
        throw new Error('Os capítulos EPUB excedem 32 MiB descompactados.');
      }
    }
    spineItems.push(entry);
    if (spineItems.length > MAX_EPUB_SPINE_ITEMS) {
      throw new Error('O EPUB excede 50 capítulos na ordem de leitura.');
    }
  }
  if (!spineItems.length) throw new Error('O EPUB não contém capítulos na ordem de leitura.');

  const chapters: string[] = [];
  let extractedBytes = 0;
  for (const entry of spineItems) {
    throwIfAborted(signal);
    const bytes = await readZipEntryBytes(entry, MAX_EPUB_CHAPTER_BYTES, signal);
    extractedBytes += bytes.byteLength;
    if (extractedBytes > MAX_EPUB_SPINE_BYTES) {
      throw new Error('Os capítulos EPUB excedem 32 MiB descompactados.');
    }
    const document = parseSafeXml(bytes, 'capítulo XHTML');
    const body = document.getElementsByTagNameNS('*', 'body').item(0) ?? document.documentElement;
    const text = normalizeReadingText(extractReadableText(body));
    if (text) chapters.push(text);
    if (chapters.join('\n\n').length > MAX_READING_TEXT_CHARS) {
      throw new Error('O EPUB excede 200.000 caracteres de texto.');
    }
  }
  const text = chapters.join('\n\n');
  if (!text) throw new Error('O EPUB não contém texto de leitura.');
  return text;
}

async function readRequiredEntry(
  entries: Map<string, SafeZipEntry>,
  path: string,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const entry = entries.get(path);
  if (!entry) throw new Error(`O EPUB não contém ${path}.`);
  if (entry.originalBytes !== null && entry.originalBytes > maxBytes) {
    throw new Error(`A entrada EPUB ${path} excede o limite aceito.`);
  }
  return readZipEntryBytes(entry, maxBytes, signal);
}

function parseSafeXml(bytes: Uint8Array, label: string): XMLDocument {
  const source = decodeUtf8(bytes);
  if (/<!(?:DOCTYPE|ENTITY)\b/iu.test(source)) {
    throw new Error(`O ${label} contém declarações XML não aceitas.`);
  }
  const document = new DOMParser().parseFromString(source, 'application/xml');
  if (document.getElementsByTagName('parsererror').length) {
    throw new Error(`O ${label} não é XML válido.`);
  }
  return document;
}

function decodeUtf8(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('O EPUB contém um arquivo de texto que não está em UTF-8 válido.');
  }
}

function resolveEpubPath(packagePath: string, href: string): string {
  if (!href || href.startsWith('/') || href.startsWith('\\\\') || href.includes('\\')) {
    throw new Error('O EPUB referencia conteúdo fora do arquivo local.');
  }
  let resolved: URL;
  try {
    resolved = new URL(href, new URL(packagePath, `${EPUB_VIRTUAL_ORIGIN}/`));
  } catch {
    throw new Error('O EPUB contém uma referência de capítulo inválida.');
  }
  if (resolved.origin !== EPUB_VIRTUAL_ORIGIN || resolved.username || resolved.password) {
    throw new Error('O EPUB referencia conteúdo fora do arquivo local.');
  }
  let path: string;
  try {
    path = decodeURIComponent(resolved.pathname.slice(1));
  } catch {
    throw new Error('O EPUB contém um caminho de capítulo inválido.');
  }
  return normalizeSafeArchivePath(path);
}

function extractReadableText(root: Node): string {
  if (root.nodeType === Node.TEXT_NODE) return root.nodeValue ?? '';
  if (!(root instanceof Element)) return '';
  const element = root;
  const name = (element.localName || element.tagName).toLowerCase();
  if (
    ['script', 'style', 'noscript', 'svg', 'iframe', 'object', 'embed', 'audio', 'video'].includes(
      name,
    )
  ) {
    return '';
  }
  if (name === 'ruby') {
    const children: Node[] = [];
    element.childNodes.forEach((child) => children.push(child));
    const base = children
      .filter((child) => {
        const childName = child instanceof Element ? child.localName.toLowerCase() : '';
        return childName !== 'rt' && childName !== 'rp';
      })
      .map((child) => extractReadableText(child))
      .join('')
      .trim();
    const reading = children
      .filter((child) => child instanceof Element && child.localName.toLowerCase() === 'rt')
      .map((child) => extractReadableText(child))
      .join('')
      .trim();
    return reading ? `${base}（${reading}）` : base;
  }
  if (name === 'br') return '\n';
  const children: Node[] = [];
  element.childNodes.forEach((child) => children.push(child));
  const content = children.map((child) => extractReadableText(child)).join('');
  if (/^(?:address|article|blockquote|div|h[1-6]|li|p|section|tr)$/u.test(name)) {
    return `${content}\n`;
  }
  return content;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('A leitura do EPUB foi cancelada.', 'AbortError');
}
