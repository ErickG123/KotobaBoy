import type {
  ReadingImageCropBounds,
  ReadingImageSelection,
  ReadingSource,
} from '../models/reading-source.model';

export const MAX_READING_TEXT_CHARS = 200_000;
export const MAX_ANALYSIS_CHUNK_CHARS = 20_000;
export const MAX_READING_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_READING_IMAGE_PIXELS = 16_000_000;
export const MAX_READING_PDF_PAGES = 50;
export const MAX_READING_PDF_BYTES = 64 * 1024 * 1024;
export const MAX_READING_PDF_PAGES_BYTES = 64 * 1024 * 1024;
export const MAX_READING_PDF_SIDE = 8192;
export const MAX_READING_CBZ_BYTES = 64 * 1024 * 1024;
export const MAX_READING_CBZ_ENTRIES = 500;
const MIN_READING_CROP_PIXELS = 2;

export function validateCbzArchiveSize(byteLength: number): void {
  if (!Number.isInteger(byteLength) || byteLength < 22 || byteLength > MAX_READING_CBZ_BYTES) {
    throw new Error('O CBZ precisa ter entre 22 bytes e 64 MiB.');
  }
}

export function validateCbzEntryCount(entryCount: number): void {
  if (!Number.isInteger(entryCount) || entryCount < 0 || entryCount > MAX_READING_CBZ_ENTRIES) {
    throw new Error('O arquivo CBZ excede 500 entradas.');
  }
}

export function validateCbzPageCount(pageCount: number): void {
  if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > MAX_READING_PDF_PAGES) {
    throw new Error('O CBZ precisa ter entre 1 e 50 páginas PNG.');
  }
}

export function normalizeSafeArchivePath(name: string): string {
  const normalized = name.replaceAll('\\', '/');
  const path = normalized.endsWith('/') ? normalized.slice(0, -1) : normalized;
  const segments = path.split('/');
  if (
    !path ||
    path.startsWith('/') ||
    path.includes(':') ||
    path.includes('\0') ||
    segments.some((segment) => !segment || segment === '.' || segment === '..')
  ) {
    throw new Error('O arquivo compactado contém um nome de caminho inseguro.');
  }
  return normalized;
}

export function validateCbzPageBytes(pageBytes: number, totalBytes: number): number {
  if (!Number.isInteger(pageBytes) || pageBytes < 1 || pageBytes > MAX_READING_IMAGE_BYTES) {
    throw new Error('A página PNG do CBZ excede 8 MiB.');
  }
  const nextTotal = totalBytes + pageBytes;
  if (!Number.isInteger(totalBytes) || totalBytes < 0 || nextTotal > MAX_READING_CBZ_BYTES) {
    throw new Error('As páginas PNG do CBZ excedem 64 MiB no total.');
  }
  return nextTotal;
}

export function validatePdfInputSize(byteLength: number): void {
  if (!Number.isInteger(byteLength) || byteLength < 8 || byteLength > MAX_READING_PDF_BYTES) {
    throw new Error('O PDF precisa ter entre 8 bytes e 64 MiB.');
  }
}

export function validatePdfPageCount(pageCount: number): void {
  if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > MAX_READING_PDF_PAGES) {
    throw new Error('O PDF precisa ter entre 1 e 50 páginas.');
  }
}

export function validatePdfRasterOutput(
  width: number,
  height: number,
  pageBytes: number,
  totalBytes: number,
): number {
  validatePdfRasterDimensions(width, height);
  if (!Number.isInteger(pageBytes) || pageBytes < 1 || pageBytes > MAX_READING_IMAGE_BYTES) {
    throw new Error('A página renderizada do PDF excede 8 MiB.');
  }
  const nextTotal = totalBytes + pageBytes;
  if (!Number.isInteger(totalBytes) || totalBytes < 0 || nextTotal > MAX_READING_PDF_PAGES_BYTES) {
    throw new Error('As páginas renderizadas excedem 64 MiB no total.');
  }
  return nextTotal;
}

export function validatePdfRasterDimensions(width: number, height: number): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_READING_PDF_SIDE ||
    height > MAX_READING_PDF_SIDE ||
    width * height > MAX_READING_IMAGE_PIXELS
  ) {
    throw new Error('A página do PDF excede os limites de renderização.');
  }
}

export function boundedPdfScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('O PDF contém uma página com dimensões inválidas.');
  }
  return Math.min(
    1,
    Math.sqrt(MAX_READING_IMAGE_PIXELS / (width * height)),
    MAX_READING_PDF_SIDE / width,
    MAX_READING_PDF_SIDE / height,
  );
}

export function selectionFromDrag(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): ReadingImageSelection {
  const x1 = clampUnit(startX);
  const y1 = clampUnit(startY);
  const x2 = clampUnit(endX);
  const y2 = clampUnit(endY);
  return {
    left: Math.min(x1, x2),
    top: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

export function moveImageSelection(
  selection: ReadingImageSelection,
  horizontal: number,
  vertical: number,
): ReadingImageSelection {
  const left = clamp(selection.left + horizontal, 0, 1 - selection.width);
  const top = clamp(selection.top + vertical, 0, 1 - selection.height);
  return { ...selection, left, top };
}

export function resizeImageSelection(
  selection: ReadingImageSelection,
  horizontal: number,
  vertical: number,
): ReadingImageSelection {
  const minWidth = Math.min(0.02, 1 - selection.left);
  const minHeight = Math.min(0.02, 1 - selection.top);
  const width = clamp(selection.width + horizontal, minWidth, 1 - selection.left);
  const height = clamp(selection.height + vertical, minHeight, 1 - selection.top);
  return { ...selection, width, height };
}

export function imageSelectionToPixels(
  selection: ReadingImageSelection,
  naturalWidth: number,
  naturalHeight: number,
): ReadingImageCropBounds {
  if (
    !Number.isInteger(naturalWidth) ||
    !Number.isInteger(naturalHeight) ||
    naturalWidth < 1 ||
    naturalHeight < 1 ||
    naturalWidth * naturalHeight > MAX_READING_IMAGE_PIXELS
  ) {
    throw new Error('As dimensões da imagem não permitem recorte seguro.');
  }
  const left = clampUnit(selection.left);
  const top = clampUnit(selection.top);
  const right = clamp(left + clampUnit(selection.width), left, 1);
  const bottom = clamp(top + clampUnit(selection.height), top, 1);
  const x = Math.floor(left * naturalWidth);
  const y = Math.floor(top * naturalHeight);
  const width = Math.min(naturalWidth - x, Math.ceil(right * naturalWidth) - x);
  const height = Math.min(naturalHeight - y, Math.ceil(bottom * naturalHeight) - y);
  if (width < MIN_READING_CROP_PIXELS || height < MIN_READING_CROP_PIXELS) {
    throw new Error('Selecione uma região maior para executar o OCR.');
  }
  return { x, y, width, height };
}

export async function readingEditionHash(pageHashes: string[]): Promise<string> {
  if (
    pageHashes.length < 1 ||
    pageHashes.length > 50 ||
    pageHashes.some((hash) => !/^[a-f\d]{64}$/iu.test(hash))
  ) {
    throw new Error('O conjunto de páginas não tem uma identidade válida.');
  }
  return sha256(new TextEncoder().encode(`kotobaboy-reading-edition-v1\n${pageHashes.join('\n')}`));
}

export async function cropLocalPng(
  bytes: Uint8Array,
  selection: ReadingImageSelection,
): Promise<Uint8Array> {
  if (bytes.byteLength > MAX_READING_IMAGE_BYTES) {
    throw new Error('A imagem excede o limite de 8 MiB.');
  }
  const stableBytes = new Uint8Array(bytes.byteLength);
  stableBytes.set(bytes);
  const bitmap = await createImageBitmap(new Blob([stableBytes], { type: 'image/png' }));
  const canvas = document.createElement('canvas');
  try {
    const bounds = imageSelectionToPixels(selection, bitmap.width, bitmap.height);
    canvas.width = bounds.width;
    canvas.height = bounds.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível preparar o recorte local.');
    context.drawImage(
      bitmap,
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
      0,
      0,
      bounds.width,
      bounds.height,
    );
    const crop = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error('Não foi possível codificar o recorte PNG.'));
      }, 'image/png');
    });
    if (crop.size > MAX_READING_IMAGE_BYTES) {
      throw new Error('O recorte PNG excede o limite de 8 MiB.');
    }
    return new Uint8Array(await crop.arrayBuffer());
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function normalizeReadingText(text: string): string {
  return text.replace(/\r\n?/g, '\n').normalize('NFC').trim();
}

export function extractStudySourceContext(
  text: string,
  tokenStart: number,
  tokenEnd: number,
): string | null {
  if (
    !Number.isSafeInteger(tokenStart) ||
    !Number.isSafeInteger(tokenEnd) ||
    tokenStart < 0 ||
    tokenEnd <= tokenStart ||
    tokenEnd > text.length
  ) {
    return null;
  }

  const isBoundary = (character: string | undefined): boolean =>
    character === undefined || /[\r\n。！？!?]/u.test(character);
  let start = tokenStart;
  let end = tokenEnd;
  while (start > 0 && !isBoundary(text[start - 1])) start -= 1;
  while (end < text.length && !isBoundary(text[end])) end += 1;
  if (end < text.length && /[。！？!?]/u.test(text[end])) end += 1;

  const maxChars = 2_000;
  if (end - start > maxChars) {
    const center = Math.floor((tokenStart + tokenEnd) / 2);
    start = Math.max(start, center - Math.floor(maxChars / 2));
    end = Math.min(end, start + maxChars);
    start = Math.max(start, end - maxChars);
  }
  const context = text.slice(start, end).trim();
  return context || null;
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

function clampUnit(value: number): number {
  return clamp(value, 0, 1);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));
}
