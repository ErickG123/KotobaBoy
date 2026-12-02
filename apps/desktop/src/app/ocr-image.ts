export type OcrPreprocessing = 'original' | 'nearest-2x' | 'nearest-4x' | 'nearest-6x' | 'gray-contrast-4x' | 'threshold-4x';

export interface OcrImageOptions {
  scale: number;
  filter: 'none' | 'gray-contrast' | 'threshold';
}

export function ocrImageOptions(mode: OcrPreprocessing): OcrImageOptions {
  switch (mode) {
    case 'nearest-2x': return { scale: 2, filter: 'none' };
    case 'nearest-4x': return { scale: 4, filter: 'none' };
    case 'nearest-6x': return { scale: 6, filter: 'none' };
    case 'gray-contrast-4x': return { scale: 4, filter: 'gray-contrast' };
    case 'threshold-4x': return { scale: 4, filter: 'threshold' };
    default: return { scale: 1, filter: 'none' };
  }
}

export function preprocessOcrPixels(data: Uint8ClampedArray, filter: OcrImageOptions['filter']): void {
  if (filter === 'none') return;
  for (let i = 0; i + 3 < data.length; i += 4) {
    const gray = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    const value = filter === 'threshold' ? (gray >= 160 ? 255 : 0) : Math.max(0, Math.min(255, (gray - 128) * 1.5 + 128));
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
  }
}

export function createOcrCanvas(source: HTMLCanvasElement, sx: number, sy: number, width: number, height: number, mode: OcrPreprocessing): HTMLCanvasElement {
  const options = ocrImageOptions(mode);
  const output = document.createElement('canvas');
  output.width = width * options.scale;
  output.height = height * options.scale;
  const context = output.getContext('2d', { willReadFrequently: options.filter !== 'none' });
  if (!context) throw new Error('Nao foi possivel preparar a imagem OCR');
  context.imageSmoothingEnabled = false;
  context.drawImage(source, sx, sy, width, height, 0, 0, output.width, output.height);
  if (options.filter !== 'none') {
    const pixels = context.getImageData(0, 0, output.width, output.height);
    preprocessOcrPixels(pixels.data, options.filter);
    context.putImageData(pixels, 0, 0);
  }
  return output;
}
