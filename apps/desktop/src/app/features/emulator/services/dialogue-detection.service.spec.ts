import { describe, expect, it } from 'vitest';
import { DialogueDetectionService } from './dialogue-detection.service';

function highContrastFrame(): Uint8ClampedArray {
  const width = 32;
  const height = 24;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = x < width / 2 ? 0 : 255;
      const offset = (y * width + x) * 4;
      rgba[offset] = value;
      rgba[offset + 1] = value;
      rgba[offset + 2] = value;
      rgba[offset + 3] = 255;
    }
  }
  return rgba;
}

describe('DialogueDetectionService', () => {
  it('emits one stable candidate per frame in a session and resets after session changes', () => {
    const service = new DialogueDetectionService();
    const romSha256 = 'a'.repeat(64);
    const frame = highContrastFrame();
    expect(service.start(romSha256, 1, { left: 0, top: 0, width: 1, height: 1 }, 3)).toBe(true);

    expect(service.observe(frame, 32, 24, 1)).toBeNull();
    expect(service.observe(frame, 32, 24, 1)).toBeNull();
    const candidate = service.observe(frame, 32, 24, 1);
    expect(candidate?.romSha256).toBe(romSha256);
    expect(service.observe(frame, 32, 24, 1)).toBeNull();

    expect(service.observe(frame, 32, 24, 2)).toBeNull();
    expect(service.observe(frame, 32, 24, 2)).toBeNull();
    expect(service.observe(frame, 32, 24, 2)?.sessionId).toBe(2);
    expect(service.metrics().candidateCount).toBe(1);
    service.stop();
    expect(service.state()).toBe('manual');
    localStorage.removeItem(`kotobaboy.dialogue-detection.v1.${romSha256}`);
  });

  it('rejects an empty or invalid detection region before enabling', () => {
    const service = new DialogueDetectionService();
    expect(service.start('invalid-hash', 1, { left: 0, top: 0, width: 1, height: 1 })).toBe(false);
    expect(service.start('b'.repeat(64), 1, { left: 0.9, top: 0, width: 0.2, height: 1 })).toBe(
      false,
    );
    expect(service.state()).toBe('manual');
  });

  it('measures stable-candidate latency and counts ignored and deferred samples', () => {
    const service = new DialogueDetectionService();
    const romSha256 = 'd'.repeat(64);
    const frame = highContrastFrame();
    expect(service.start(romSha256, 4, { left: 0, top: 0, width: 1, height: 1 }, 3)).toBe(true);

    service.observe(frame, 32, 24, 4, 100);
    service.observe(frame, 32, 24, 4, 350);
    const candidate = service.observe(frame, 32, 24, 4, 600);

    expect(candidate?.latencyMs).toBe(500);
    service.ignoreCandidate();
    service.recordDeferredSample();
    expect(service.metrics()).toEqual({
      candidateCount: 1,
      ignoredCandidateCount: 1,
      deferredSampleCount: 1,
      lastDetectionLatencyMs: 500,
    });
    service.stop();
    localStorage.removeItem(`kotobaboy.dialogue-detection.v1.${romSha256}`);
  });
});
