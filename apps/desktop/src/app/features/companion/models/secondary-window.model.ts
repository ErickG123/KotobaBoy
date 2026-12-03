export interface SecondaryWindowState {
  schemaVersion: 1;
  sessionId: string;
  captureId: string;
  revision: number;
  romSha256: string | null;
  text: string | null;
  updatedAt: number;
}

export interface CompanionWindowLayout {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function isSecondaryWindowState(value: unknown): value is SecondaryWindowState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const state = value as Record<string, unknown>;
  return (
    state['schemaVersion'] === 1 &&
    typeof state['sessionId'] === 'string' &&
    state['sessionId'].length > 0 &&
    state['sessionId'].length <= 128 &&
    typeof state['captureId'] === 'string' &&
    state['captureId'].length > 0 &&
    state['captureId'].length <= 128 &&
    typeof state['revision'] === 'number' &&
    Number.isSafeInteger(state['revision']) &&
    state['revision'] > 0 &&
    (state['romSha256'] === null ||
      (typeof state['romSha256'] === 'string' && /^[a-f0-9]{64}$/i.test(state['romSha256']))) &&
    (state['text'] === null ||
      (typeof state['text'] === 'string' && [...state['text']].length <= 20_000)) &&
    typeof state['updatedAt'] === 'number' &&
    Number.isSafeInteger(state['updatedAt']) &&
    state['updatedAt'] > 0
  );
}
