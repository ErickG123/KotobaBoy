import type { OverlayExpectation, OverlayPayload } from '../models/overlay.model';

export function isOverlayPayloadCurrent(
  payload: OverlayPayload,
  expected: OverlayExpectation,
): boolean {
  return (
    expected.enabled &&
    expected.assistanceLevel >= 4 &&
    payload.romSha256 === expected.romSha256 &&
    payload.sessionId === expected.sessionId &&
    payload.generation === expected.generation &&
    payload.sourceText === expected.sourceText &&
    payload.expiresAt > expected.now
  );
}
