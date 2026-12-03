import { AnnotationMode, GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import type { ReadingImagePage } from '../models/reading-source.model';
import {
  boundedPdfScale,
  identifyLocalPng,
  validatePdfInputSize,
  validatePdfPageCount,
  validatePdfRasterDimensions,
  validatePdfRasterOutput,
} from './reading-source.util';

GlobalWorkerOptions.workerSrc = new URL(
  'assets/pdfjs/pdf.worker.min.mjs',
  document.baseURI,
).toString();

export async function renderPdfAsPngPages(
  file: File,
  signal?: AbortSignal,
): Promise<ReadingImagePage[]> {
  validatePdfInputSize(file.size);
  throwIfAborted(signal);
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = getDocument({
    data,
    cMapPacked: true,
    cMapUrl: new URL('assets/pdfjs/cmaps/', document.baseURI).toString(),
    disableAutoFetch: true,
    disableStream: true,
    enableXfa: false,
    maxImageSize: 16_000_000,
    standardFontDataUrl: new URL('assets/pdfjs/standard_fonts/', document.baseURI).toString(),
    stopAtErrors: true,
    wasmUrl: new URL('assets/pdfjs/wasm/', document.baseURI).toString(),
  });
  const cancelLoading = (): void => {
    void loadingTask.destroy().catch(() => undefined);
  };
  signal?.addEventListener('abort', cancelLoading, { once: true });
  const pages: ReadingImagePage[] = [];
  let totalBytes = 0;
  try {
    const document = await loadingTask.promise;
    validatePdfPageCount(document.numPages);
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      throwIfAborted(signal);
      const page = await document.getPage(pageNumber);
      const initialViewport = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: boundedPdfScale(initialViewport.width, initialViewport.height),
      });
      const width = Math.floor(viewport.width);
      const height = Math.floor(viewport.height);
      validatePdfRasterDimensions(width, height);

      const canvas = window.document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Não foi possível preparar a renderização do PDF.');
      const renderTask = page.render({
        canvas,
        viewport,
        annotationMode: AnnotationMode.DISABLE,
        background: '#ffffff',
      });
      const cancelRender = (): void => renderTask.cancel();
      signal?.addEventListener('abort', cancelRender, { once: true });
      try {
        await renderTask.promise;
        const blob = await canvasToPng(canvas);
        totalBytes = validatePdfRasterOutput(width, height, blob.size, totalBytes);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const displayName = `${file.name} · ${pageNumber}`;
        const source = await identifyLocalPng(displayName, bytes);
        pages.push({ source, bytes, objectUrl: URL.createObjectURL(blob) });
      } finally {
        signal?.removeEventListener('abort', cancelRender);
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    return pages;
  } catch (error) {
    for (const page of pages) URL.revokeObjectURL(page.objectUrl);
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new Error('Este leitor não abre PDFs protegidos por senha.');
    }
    if (
      error instanceof Error &&
      (error.name === 'InvalidPDFException' || error.name === 'FormatError')
    ) {
      throw new Error('O arquivo está inválido ou incompleto e não pôde ser aberto como PDF.');
    }
    throw error;
  } finally {
    signal?.removeEventListener('abort', cancelLoading);
    await loadingTask.destroy();
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('A renderização do PDF foi cancelada.', 'AbortError');
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Não foi possível codificar uma página do PDF.'));
    }, 'image/png');
  });
}
