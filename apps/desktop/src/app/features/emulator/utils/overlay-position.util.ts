import type { OverlayPositionPoint } from '../models/overlay.model';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampOverlayPosition(
  position: OverlayPositionPoint,
  stageWidth: number,
  stageHeight: number,
  overlayWidth: number,
  overlayHeight: number,
): OverlayPositionPoint {
  if (
    !Number.isFinite(stageWidth) ||
    !Number.isFinite(stageHeight) ||
    !Number.isFinite(overlayWidth) ||
    !Number.isFinite(overlayHeight) ||
    stageWidth <= 0 ||
    stageHeight <= 0 ||
    overlayWidth <= 0 ||
    overlayHeight <= 0
  ) {
    return { xPercent: 50, yPercent: 50 };
  }

  const horizontalMargin = Math.min(50, (overlayWidth / stageWidth) * 50 + 1);
  const verticalMargin = Math.min(50, (overlayHeight / stageHeight) * 50 + 1);
  const x = Number.isFinite(position.xPercent) ? position.xPercent : 50;
  const y = Number.isFinite(position.yPercent) ? position.yPercent : 50;
  return {
    xPercent: clamp(x, horizontalMargin, 100 - horizontalMargin),
    yPercent: clamp(y, verticalMargin, 100 - verticalMargin),
  };
}
