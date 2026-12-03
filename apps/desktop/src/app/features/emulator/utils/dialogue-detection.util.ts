import type {
  DialogueDetectionRegion,
  DialogueFrameSample,
} from '../models/dialogue-detection.model';

const SAMPLE_COLUMNS = 16;
const SAMPLE_ROWS = 12;
const MIN_LUMA_VARIANCE = 90;

export function sampleDialogueRegion(
  rgba: Uint8ClampedArray,
  frameWidth: number,
  frameHeight: number,
  region: DialogueDetectionRegion,
): DialogueFrameSample | null {
  if (
    frameWidth <= 0 ||
    frameHeight <= 0 ||
    rgba.length < frameWidth * frameHeight * 4 ||
    !isValidRegion(region)
  ) {
    return null;
  }

  const left = Math.floor(region.left * frameWidth);
  const top = Math.floor(region.top * frameHeight);
  const width = Math.max(1, Math.ceil(region.width * frameWidth));
  const height = Math.max(1, Math.ceil(region.height * frameHeight));
  const luma = new Uint8Array(SAMPLE_COLUMNS * SAMPLE_ROWS);
  let sum = 0;
  let sumSquares = 0;

  for (let y = 0; y < SAMPLE_ROWS; y += 1) {
    const sourceY = Math.min(frameHeight - 1, top + Math.floor(((y + 0.5) * height) / SAMPLE_ROWS));
    for (let x = 0; x < SAMPLE_COLUMNS; x += 1) {
      const sourceX = Math.min(
        frameWidth - 1,
        left + Math.floor(((x + 0.5) * width) / SAMPLE_COLUMNS),
      );
      const offset = (sourceY * frameWidth + sourceX) * 4;
      const value = Math.round(
        rgba[offset] * 0.2126 + rgba[offset + 1] * 0.7152 + rgba[offset + 2] * 0.0722,
      );
      const index = y * SAMPLE_COLUMNS + x;
      luma[index] = value;
      sum += value;
      sumSquares += value * value;
    }
  }

  const average = sum / luma.length;
  const variance = Math.max(0, sumSquares / luma.length - average * average);
  const fingerprint = Array.from(luma, (value) => (value >>> 4).toString(16)).join('');
  return { fingerprint, luma, variance };
}

export function dialogueFrameDifference(left: Uint8Array, right: Uint8Array): number {
  if (left.length === 0 || left.length !== right.length) return 1;
  let total = 0;
  for (let index = 0; index < left.length; index += 1) {
    total += Math.abs(left[index] - right[index]);
  }
  return total / left.length / 255;
}

export function hasDialogueContrast(variance: number): boolean {
  return variance >= MIN_LUMA_VARIANCE;
}

function isValidRegion(region: DialogueDetectionRegion): boolean {
  return (
    Number.isFinite(region.left) &&
    Number.isFinite(region.top) &&
    Number.isFinite(region.width) &&
    Number.isFinite(region.height) &&
    region.left >= 0 &&
    region.top >= 0 &&
    region.width > 0 &&
    region.height > 0 &&
    region.left + region.width <= 1 &&
    region.top + region.height <= 1
  );
}
