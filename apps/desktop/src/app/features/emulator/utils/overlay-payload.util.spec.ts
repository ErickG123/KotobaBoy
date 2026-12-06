import { describe, expect, it } from 'vitest';
import type { OverlayExpectation, OverlayPayload } from '../models/overlay.model';
import { isOverlayPayloadCurrent } from './overlay-payload.util';

const payload: OverlayPayload = {
  romSha256: 'a'.repeat(64),
  sessionId: '7',
  generation: 3,
  frameSequence: 118,
  sourceText: '準備しておく。',
  translatedText: 'Vou preparar.',
  expiresAt: 20_000,
  roi: { x: 2, y: 3, width: 80, height: 30, frameWidth: 160, frameHeight: 144 },
};

const expected: OverlayExpectation = {
  romSha256: payload.romSha256,
  sessionId: payload.sessionId,
  generation: payload.generation,
  sourceText: payload.sourceText,
  now: 10_000,
  assistanceLevel: 4,
  enabled: true,
};

describe('isOverlayPayloadCurrent', () => {
  it('accepts only the current ROM session, capture generation, text, TTL and help level', () => {
    expect(isOverlayPayloadCurrent(payload, expected)).toBe(true);
    expect(isOverlayPayloadCurrent(payload, { ...expected, sessionId: '8' })).toBe(false);
    expect(isOverlayPayloadCurrent(payload, { ...expected, generation: 4 })).toBe(false);
    expect(isOverlayPayloadCurrent(payload, { ...expected, sourceText: '別の文' })).toBe(false);
    expect(isOverlayPayloadCurrent(payload, { ...expected, now: payload.expiresAt })).toBe(false);
    expect(isOverlayPayloadCurrent(payload, { ...expected, assistanceLevel: 3 })).toBe(false);
    expect(isOverlayPayloadCurrent(payload, { ...expected, enabled: false })).toBe(false);
  });
});
