import type { CompanionWindowLayout } from '../models/secondary-window.model';

export function parseCompanionWindowLayout(raw: string | null): CompanionWindowLayout | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    const candidate = value as Record<string, unknown>;
    const { x, y, width, height } = candidate;
    if (
      typeof x !== 'number' ||
      !Number.isSafeInteger(x) ||
      typeof y !== 'number' ||
      !Number.isSafeInteger(y) ||
      typeof width !== 'number' ||
      !Number.isSafeInteger(width) ||
      width < 240 ||
      typeof height !== 'number' ||
      !Number.isSafeInteger(height) ||
      height < 240
    ) {
      return null;
    }
    return { x, y, width, height };
  } catch {
    return null;
  }
}

export function restoreCompanionWindowLayout(
  saved: CompanionWindowLayout | null,
  monitors: CompanionWindowLayout[],
): CompanionWindowLayout | null {
  if (monitors.length === 0) return null;
  const intersecting = saved
    ? monitors
        .map((monitor) => ({ monitor, visibleArea: visibleArea(saved, monitor) }))
        .filter((entry) => entry.visibleArea >= 3_600)
        .sort((left, right) => right.visibleArea - left.visibleArea)[0]?.monitor
    : undefined;
  const monitor = intersecting ?? monitors[0];
  const width = Math.max(
    Math.min(360, monitor.width),
    Math.min(saved?.width ?? 520, monitor.width),
  );
  const height = Math.max(
    Math.min(480, monitor.height),
    Math.min(saved?.height ?? 720, monitor.height),
  );
  if (!intersecting || !saved) {
    return {
      x: monitor.x + Math.max(0, Math.floor((monitor.width - width) / 2)),
      y: monitor.y + Math.max(0, Math.floor((monitor.height - height) / 2)),
      width,
      height,
    };
  }
  const minVisible = 60;
  const minX = monitor.x - width + minVisible;
  const maxX = monitor.x + monitor.width - minVisible;
  const minY = monitor.y - height + minVisible;
  const maxY = monitor.y + monitor.height - minVisible;
  return {
    x: Math.max(minX, Math.min(saved.x, maxX)),
    y: Math.max(minY, Math.min(saved.y, maxY)),
    width,
    height,
  };
}

function visibleArea(left: CompanionWindowLayout, right: CompanionWindowLayout): number {
  const width = Math.max(
    0,
    Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x),
  );
  const height = Math.max(
    0,
    Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y),
  );
  return width * height;
}
