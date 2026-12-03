import { describe, expect, it } from 'vitest';
import { isSecondaryWindowState } from './secondary-window.model';

const validState = {
  schemaVersion: 1,
  sessionId: 'app:session-1',
  captureId: 'capture-1',
  revision: 1,
  romSha256: 'a'.repeat(64),
  text: 'こんにちは',
  updatedAt: 1,
};

describe('secondary window state contract', () => {
  it('accepts bounded text scoped to a session and capture', () => {
    expect(isSecondaryWindowState(validState)).toBe(true);
  });

  it('rejects unsupported schema, malformed identity, and oversized text', () => {
    expect(isSecondaryWindowState({ ...validState, schemaVersion: 2 })).toBe(false);
    expect(isSecondaryWindowState({ ...validState, romSha256: '../rom' })).toBe(false);
    expect(isSecondaryWindowState({ ...validState, text: '日'.repeat(20_001) })).toBe(false);
  });
});
