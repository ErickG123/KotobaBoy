import { describe, expect, it } from 'vitest';
import type { ReplayManifest } from '../models/session-replay.model';
import {
  recordBoundedInputEvent,
  runScheduledReplay,
  validateReplayManifest,
} from './session-replay.util';

const BASE_MANIFEST: ReplayManifest = {
  schemaVersion: 1,
  id: 'homebrew-move-01',
  romSha256: 'aaaa1111',
  platform: 'gba',
  coreAbiVersion: 'abi-v4',
  nonDeterminismSources: ['wall-clock-rtc'],
  maxFrames: 10,
  events: [
    { frame: 1, mask: 1 << 4, action: 'press' },
    { frame: 4, mask: 1 << 4, action: 'release' },
  ],
  checkpoints: [
    { id: 'cp-1', frame: 2, stateHash: 'h-2', romSha256: 'aaaa1111', coreAbiVersion: 'abi-v4' },
    { id: 'cp-2', frame: 5, stateHash: 'h-5', romSha256: 'aaaa1111', coreAbiVersion: 'abi-v4' },
  ],
};

describe('session-replay.util', () => {
  it('replays frame-scheduled inputs, verifies checkpoints, and detects divergence', () => {
    const masksSeen: number[] = [];
    const ok = runScheduledReplay(BASE_MANIFEST, (frame, mask) => {
      masksSeen.push(mask);
      return { stateHash: `h-${frame}` };
    });
    expect(ok.outcome).toBe('MATCH');
    expect(ok.verifiedCheckpoints).toBe(2);
    expect(ok.neutralizedKeys).toBe(true);
    expect(masksSeen.slice(0, 6)).toEqual([0, 16, 16, 16, 0, 0]);

    const diverged = runScheduledReplay(BASE_MANIFEST, (frame) => ({
      stateHash: frame === 5 ? 'wrong-hash' : `h-${frame}`,
    }));
    expect(diverged.outcome).toBe('DIVERGED');
    expect(diverged.firstDivergenceFrame).toBe(5);
    expect(diverged.neutralizedKeys).toBe(true);
  });

  it('rejects incompatible hash/ABI, truncated JSON, and out-of-order frames, and bounds recording queue', () => {
    expect(validateReplayManifest('{bad', 'aaaa1111', 'abi-v4')).toMatchObject({
      ok: false,
      result: { outcome: 'TRUNCATED' },
    });

    expect(validateReplayManifest(JSON.stringify(BASE_MANIFEST), 'bbbb2222', 'abi-v4')).toMatchObject({
      ok: false,
      result: { outcome: 'INCOMPATIBLE' },
    });

    const outOfOrder: ReplayManifest = {
      ...BASE_MANIFEST,
      events: [
        { frame: 5, mask: 1, action: 'press' },
        { frame: 2, mask: 1, action: 'release' },
      ],
    };
    expect(validateReplayManifest(JSON.stringify(outOfOrder), 'aaaa1111', 'abi-v4')).toMatchObject({
      ok: false,
      result: { outcome: 'TRUNCATED' },
    });

    let queue = recordBoundedInputEvent([], { frame: 1, mask: 1, action: 'press' }, 2);
    queue = recordBoundedInputEvent(queue, { frame: 2, mask: 2, action: 'press' }, 2);
    queue = recordBoundedInputEvent(queue, { frame: 3, mask: 4, action: 'press' }, 2);
    expect(queue.map((e) => e.frame)).toEqual([2, 3]);
  });
});
