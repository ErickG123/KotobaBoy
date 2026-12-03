import { AsyncUnzipInflate, Unzip } from 'fflate';
import type { UnzipFile } from 'fflate';
import type { ReadingImagePage } from '../models/reading-source.model';
import {
  MAX_READING_IMAGE_BYTES,
  MAX_READING_IMAGE_PIXELS,
  MAX_READING_PDF_SIDE,
  identifyLocalPng,
  normalizeCbzEntryName,
  validateCbzArchiveSize,
  validateCbzEntryCount,
  validateCbzPageBytes,
  validateCbzPageCount,
} from './reading-source.util';

export async function renderCbzAsPngPages(
  file: File,
  signal?: AbortSignal,
): Promise<ReadingImagePage[]> {
  validateCbzArchiveSize(file.size);
  throwIfAborted(signal);
  const archiveBytes = new Uint8Array(await file.arrayBuffer());
  const pageEntries: Array<{ stream: UnzipFile; name: string }> = [];
  const pageNames = new Set<string>();
  const unzip = new Unzip();
  unzip.register(AlwaysWorkerUnzipInflate);
  let entryCount = 0;
  let expectedOutputBytes = 0;
  let archiveError: Error | null = null;
  unzip.onfile = (entry) => {
    if (archiveError) {
      entry.terminate();
      return;
    }
    try {
      entryCount += 1;
      validateCbzEntryCount(entryCount);
      const name = normalizeCbzEntryName(entry.name);
      if (name.endsWith('/')) return;
      const lowerName = name.toLowerCase();
      if (
        /\.(?:jpe?g|png|webp|gif|bmp)$/u.test(lowerName) &&
        !/\.(?:jpe?g|png)$/u.test(lowerName)
      ) {
        throw new Error('O CBZ contém imagem que não é PNG ou JPEG.');
      }
      if (!/\.(?:jpe?g|png)$/u.test(lowerName)) return;
      validateCbzPageCount(pageEntries.length + 1);
      const key = name.toLocaleLowerCase('en-US');
      if (pageNames.has(key)) throw new Error('O CBZ contém páginas PNG duplicadas.');
      pageNames.add(key);
      if (entry.originalSize !== undefined) {
        if (entry.originalSize > MAX_READING_IMAGE_BYTES) {
          throw new Error(`A página ${name} excede 8 MiB descompactada.`);
        }
        expectedOutputBytes = validateCbzPageBytes(entry.originalSize, expectedOutputBytes);
      }
      pageEntries.push({ stream: entry, name });
    } catch (error) {
      archiveError = error instanceof Error ? error : new Error(String(error));
      entry.terminate();
    }
  };

  const pages: ReadingImagePage[] = [];
  try {
    for (let offset = 0; offset < archiveBytes.length; offset += 1024 * 1024) {
      throwIfAborted(signal);
      const end = Math.min(offset + 1024 * 1024, archiveBytes.length);
      unzip.push(archiveBytes.subarray(offset, end), end === archiveBytes.length);
      await yieldToEventLoop();
    }
    if (archiveError) throw archiveError;
    if (!pageEntries.length) throw new Error('O CBZ não contém páginas PNG.');

    let totalOutputBytes = 0;
    for (const entry of pageEntries) {
      throwIfAborted(signal);
      const archivedBytes = await readArchiveEntry(entry.stream, entry.name, signal);
      const bytes = /\.jpe?g$/iu.test(entry.name)
        ? await jpegPageToPng(archivedBytes)
        : archivedBytes;
      totalOutputBytes = validateCbzPageBytes(bytes.byteLength, totalOutputBytes);
      const source = await identifyLocalPng(`${file.name} · ${entry.name}`, bytes);
      const blobBuffer = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(blobBuffer).set(bytes);
      const blob = new Blob([blobBuffer], { type: 'image/png' });
      pages.push({ source, bytes, objectUrl: URL.createObjectURL(blob) });
    }
    pages.sort((left, right) =>
      left.source.displayName.localeCompare(right.source.displayName, undefined, {
        numeric: true,
        sensitivity: 'base',
      }),
    );
    return pages;
  } catch (error) {
    for (const page of pages) URL.revokeObjectURL(page.objectUrl);
    if (error instanceof Error && error.name === 'AbortError') throw error;
    if (error instanceof Error && /^(?:O CBZ|A página|As páginas)/u.test(error.message)) {
      throw error;
    }
    throw new Error('O arquivo não é um CBZ válido ou usa uma compactação não suportada.');
  } finally {
    for (const entry of pageEntries) entry.stream.terminate();
  }
}

async function readArchiveEntry(
  entry: UnzipFile,
  name: string,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let byteLength = 0;
    let settled = false;
    const finish = (error: Error | null, bytes?: Uint8Array): void => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', cancel);
      if (error) reject(error);
      else if (bytes) resolve(bytes);
      else reject(new Error(`Não foi possível ler a página ${name}.`));
    };
    const cancel = (): void => {
      entry.terminate();
      finish(new DOMException('A leitura do CBZ foi cancelada.', 'AbortError'));
    };
    signal?.addEventListener('abort', cancel, { once: true });
    entry.ondata = (error, data, final) => {
      if (error) {
        entry.terminate();
        finish(new Error(`Não foi possível descompactar a página ${name}.`));
        return;
      }
      if (data?.byteLength) {
        byteLength += data.byteLength;
        if (byteLength > MAX_READING_IMAGE_BYTES) {
          entry.terminate();
          finish(new Error(`A página ${name} excede 8 MiB descompactada.`));
          return;
        }
        chunks.push(data.slice());
      }
      if (!final) return;
      const output = new Uint8Array(byteLength);
      let offset = 0;
      for (const chunk of chunks) {
        output.set(chunk, offset);
        offset += chunk.byteLength;
      }
      finish(null, output);
    };
    try {
      entry.start();
    } catch {
      entry.terminate();
      finish(new Error(`A página ${name} usa uma compactação não suportada.`));
    }
  });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('A leitura do CBZ foi cancelada.', 'AbortError');
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function readJpegDimensions(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error('O CBZ contém uma página JPEG inválida.');
  }
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error('O CBZ contém uma página JPEG inválida.');
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset];
    offset += 1;
    if (marker === undefined || marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) throw new Error('O CBZ contém uma página JPEG inválida.');
    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      throw new Error('O CBZ contém uma página JPEG inválida.');
    }
    if (isJpegStartOfFrame(marker)) {
      if (segmentLength < 7) throw new Error('O CBZ contém uma página JPEG inválida.');
      return {
        height: (bytes[offset + 3] << 8) | bytes[offset + 4],
        width: (bytes[offset + 5] << 8) | bytes[offset + 6],
      };
    }
    offset += segmentLength;
  }
  throw new Error('O CBZ contém uma página JPEG sem dimensões válidas.');
}

async function jpegPageToPng(bytes: Uint8Array): Promise<Uint8Array> {
  const dimensions = readJpegDimensions(bytes);
  validateJpegRasterDimensions(dimensions.width, dimensions.height);
  const inputBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(inputBuffer).set(bytes);
  const bitmap = await createImageBitmap(new Blob([inputBuffer], { type: 'image/jpeg' }));
  const canvas = window.document.createElement('canvas');
  try {
    validateJpegRasterDimensions(bitmap.width, bitmap.height);
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Não foi possível preparar uma página JPEG do CBZ.');
    context.drawImage(bitmap, 0, 0);
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Não foi possível converter uma página JPEG do CBZ.'));
      }, 'image/png');
    });
    if (png.size > MAX_READING_IMAGE_BYTES) {
      throw new Error('A página JPEG convertida do CBZ excede 8 MiB.');
    }
    return new Uint8Array(await png.arrayBuffer());
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

function validateJpegRasterDimensions(width: number, height: number): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_READING_PDF_SIDE ||
    height > MAX_READING_PDF_SIDE ||
    width * height > MAX_READING_IMAGE_PIXELS
  ) {
    throw new Error('Uma página JPEG do CBZ excede 16 megapixels ou 8192 pixels por lado.');
  }
}

function isJpegStartOfFrame(marker: number): boolean {
  return (
    marker === 0xc0 ||
    marker === 0xc1 ||
    marker === 0xc2 ||
    marker === 0xc3 ||
    marker === 0xc5 ||
    marker === 0xc6 ||
    marker === 0xc7 ||
    marker === 0xc9 ||
    marker === 0xca ||
    marker === 0xcb ||
    marker === 0xcd ||
    marker === 0xce ||
    marker === 0xcf
  );
}

class AlwaysWorkerUnzipInflate extends AsyncUnzipInflate {
  static override readonly compression = AsyncUnzipInflate.compression;

  constructor(filename: string, compressedSize?: number, originalSize?: number) {
    void compressedSize;
    void originalSize;
    super(filename, 320_000);
  }
}
