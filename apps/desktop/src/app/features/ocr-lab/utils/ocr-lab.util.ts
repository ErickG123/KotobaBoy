import type {
  OcrLabImageSize,
  OcrLabPoint,
  OcrLabRegion,
  OcrLabSelection,
} from '../models/ocr-lab.model';
import type { GameProfile } from '../../game-profiles/public-api';

const MAX_CER_CODE_POINTS = 2048;

export function characterErrorRate(reference: string, hypothesis: string): number | null {
  const referencePoints = Array.from(reference);
  const hypothesisPoints = Array.from(hypothesis);
  if (
    referencePoints.length === 0 ||
    referencePoints.length > MAX_CER_CODE_POINTS ||
    hypothesisPoints.length > MAX_CER_CODE_POINTS
  ) {
    return null;
  }
  let previous = Array.from({ length: referencePoints.length + 1 }, (_, index) => index);
  let current = new Array<number>(referencePoints.length + 1);
  for (let row = 1; row <= hypothesisPoints.length; row += 1) {
    current[0] = row;
    for (let column = 1; column <= referencePoints.length; column += 1) {
      const substitutionCost = hypothesisPoints[row - 1] === referencePoints[column - 1] ? 0 : 1;
      current[column] = Math.min(
        current[column - 1] + 1,
        previous[column] + 1,
        previous[column - 1] + substitutionCost,
      );
    }
    [previous, current] = [current, previous];
  }
  return previous[referencePoints.length] / referencePoints.length;
}

export function mapGameProfileRegionsToImage(
  profile: GameProfile,
  imageSize: OcrLabImageSize,
  expectedGameSha256: string,
  expectedPlatform: 'gb' | 'gbc' | 'gba',
): OcrLabRegion[] | null {
  if (
    profile.strategy !== 'ocr' ||
    profile.gameSha256.toLowerCase() !== expectedGameSha256.toLowerCase() ||
    profile.platform !== expectedPlatform
  ) {
    return null;
  }
  const nativeSize =
    profile.platform === 'gba' ? { width: 240, height: 160 } : { width: 160, height: 144 };
  const imageRatio = imageSize.width / imageSize.height;
  const nativeRatio = nativeSize.width / nativeSize.height;
  if (
    !Number.isFinite(imageRatio) ||
    Math.abs(imageRatio - nativeRatio) > 0.01 ||
    imageSize.width <= 0 ||
    imageSize.height <= 0
  ) {
    return null;
  }
  return profile.regions.map((region) => ({
    id: crypto.randomUUID(),
    order: region.order,
    name: region.name,
    x: Math.round((region.x * imageSize.width) / nativeSize.width),
    y: Math.round((region.y * imageSize.height) / nativeSize.height),
    width: Math.max(1, Math.round((region.width * imageSize.width) / nativeSize.width)),
    height: Math.max(1, Math.round((region.height * imageSize.height) / nativeSize.height)),
    preprocessing: region.preprocessing,
  }));
}

export function rectangleFromPoints(start: OcrLabPoint, end: OcrLabPoint): OcrLabSelection {
  return {
    left: Math.min(start.x, end.x),
    top: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

export function regionFromSelection(
  selection: OcrLabSelection,
  imageSize: OcrLabImageSize,
  id: string,
  order: number,
): OcrLabRegion | null {
  if (
    !Number.isInteger(imageSize.width) ||
    !Number.isInteger(imageSize.height) ||
    imageSize.width <= 0 ||
    imageSize.height <= 0 ||
    !Number.isInteger(order) ||
    order < 1 ||
    !id ||
    !Number.isFinite(selection.left) ||
    !Number.isFinite(selection.top) ||
    !Number.isFinite(selection.width) ||
    !Number.isFinite(selection.height) ||
    selection.left < 0 ||
    selection.top < 0 ||
    selection.width <= 0 ||
    selection.height <= 0 ||
    selection.left + selection.width > 1 ||
    selection.top + selection.height > 1
  ) {
    return null;
  }
  const x = Math.floor(selection.left * imageSize.width);
  const y = Math.floor(selection.top * imageSize.height);
  const right = Math.ceil((selection.left + selection.width) * imageSize.width);
  const bottom = Math.ceil((selection.top + selection.height) * imageSize.height);
  return {
    id,
    order,
    x,
    y,
    width: Math.max(1, Math.min(imageSize.width - x, right - x)),
    height: Math.max(1, Math.min(imageSize.height - y, bottom - y)),
  };
}
