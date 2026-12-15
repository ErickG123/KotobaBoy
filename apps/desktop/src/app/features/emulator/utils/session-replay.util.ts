import type {
  ReplayInputEvent,
  ReplayManifest,
  ReplayVerificationResult,
} from '../models/session-replay.model';

const DEFAULT_MAX_QUEUE = 10_000;

/** Records an input event into a bounded queue without unbounded memory growth. */
export function recordBoundedInputEvent(
  queue: ReadonlyArray<ReplayInputEvent>,
  event: ReplayInputEvent,
  maxQueue = DEFAULT_MAX_QUEUE,
): ReplayInputEvent[] {
  if (queue.length >= maxQueue) {
    return [...queue.slice(queue.length - maxQueue + 1), event];
  }
  return [...queue, event];
}

/** Parses and validates a versioned replay manifest against ROM hash, ABI, and frame ordering. */
export function validateReplayManifest(
  rawJson: string,
  expectedRomSha256: string,
  expectedCoreAbi: string,
): { ok: true; manifest: ReplayManifest } | { ok: false; result: ReplayVerificationResult } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      result: {
        outcome: 'TRUNCATED',
        firstDivergenceFrame: null,
        reason: 'Manifesto de replay truncado ou JSON inválido.',
        neutralizedKeys: true,
        verifiedCheckpoints: 0,
      },
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      result: {
        outcome: 'TRUNCATED',
        firstDivergenceFrame: null,
        reason: 'Estrutura do manifesto de replay inválida.',
        neutralizedKeys: true,
        verifiedCheckpoints: 0,
      },
    };
  }

  const candidate = parsed as Partial<ReplayManifest>;
  if (
    candidate.schemaVersion !== 1 ||
    typeof candidate.id !== 'string' ||
    typeof candidate.romSha256 !== 'string' ||
    typeof candidate.coreAbiVersion !== 'string' ||
    typeof candidate.maxFrames !== 'number' ||
    !Array.isArray(candidate.events) ||
    !Array.isArray(candidate.checkpoints)
  ) {
    return {
      ok: false,
      result: {
        outcome: 'TRUNCATED',
        firstDivergenceFrame: null,
        reason: 'Campos obrigatórios ausentes no manifesto de replay.',
        neutralizedKeys: true,
        verifiedCheckpoints: 0,
      },
    };
  }

  if (
    candidate.romSha256.toLowerCase() !== expectedRomSha256.toLowerCase() ||
    candidate.coreAbiVersion !== expectedCoreAbi
  ) {
    return {
      ok: false,
      result: {
        outcome: 'INCOMPATIBLE',
        firstDivergenceFrame: 0,
        reason: 'Hash da ROM ou versão de ABI do core incompatível com o replay.',
        neutralizedKeys: true,
        verifiedCheckpoints: 0,
      },
    };
  }

  let lastFrame = -1;
  for (const event of candidate.events) {
    if (
      typeof event.frame !== 'number' ||
      event.frame < 0 ||
      event.frame < lastFrame ||
      event.frame > candidate.maxFrames
    ) {
      return {
        ok: false,
        result: {
          outcome: 'TRUNCATED',
          firstDivergenceFrame: typeof event.frame === 'number' ? event.frame : null,
          reason: 'Eventos de replay fora de ordem ou além de maxFrames.',
          neutralizedKeys: true,
          verifiedCheckpoints: 0,
        },
      };
    }
    lastFrame = event.frame;
  }

  return { ok: true, manifest: candidate as ReplayManifest };
}

/**
 * Executes deterministic frame-scheduled input replay against observed frame state hashes.
 * Always neutralizes held keys (mask = 0) on completion, divergence, or cancellation.
 */
export function runScheduledReplay(
  manifest: ReplayManifest,
  stepFrame: (frame: number, activeMask: number) => { stateHash: string; cancelled?: boolean },
): ReplayVerificationResult {
  let activeMask = 0;
  let eventIdx = 0;
  let checkpointIdx = 0;
  let verifiedCheckpoints = 0;

  try {
    for (let frame = 0; frame <= manifest.maxFrames; frame += 1) {
      while (eventIdx < manifest.events.length && manifest.events[eventIdx].frame === frame) {
        const ev = manifest.events[eventIdx];
        activeMask = ev.action === 'press' ? activeMask | ev.mask : activeMask & ~ev.mask;
        eventIdx += 1;
      }

      const observed = stepFrame(frame, activeMask);
      if (observed.cancelled) {
        activeMask = 0;
        return {
          outcome: 'CANCELLED',
          firstDivergenceFrame: frame,
          reason: 'Replay cancelado durante execução.',
          neutralizedKeys: true,
          verifiedCheckpoints,
        };
      }

      while (
        checkpointIdx < manifest.checkpoints.length &&
        manifest.checkpoints[checkpointIdx].frame === frame
      ) {
        const expected = manifest.checkpoints[checkpointIdx];
        if (observed.stateHash !== expected.stateHash) {
          activeMask = 0;
          return {
            outcome: 'DIVERGED',
            firstDivergenceFrame: frame,
            reason: `Divergência no checkpoint ${expected.id}: esperado ${expected.stateHash}, obtido ${observed.stateHash}.`,
            neutralizedKeys: true,
            verifiedCheckpoints,
          };
        }
        verifiedCheckpoints += 1;
        checkpointIdx += 1;
      }

      if (
        eventIdx >= manifest.events.length &&
        checkpointIdx >= manifest.checkpoints.length
      ) {
        break;
      }
    }
  } finally {
    activeMask = 0;
  }

  return {
    outcome: 'MATCH',
    firstDivergenceFrame: null,
    reason: null,
    neutralizedKeys: activeMask === 0,
    verifiedCheckpoints,
  };
}
