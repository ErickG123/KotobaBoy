import type {
  OcrLabImageSize,
  OcrLabPoint,
  OcrLabRegion,
  OcrLabSelection,
} from '../models/ocr-lab.model';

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
