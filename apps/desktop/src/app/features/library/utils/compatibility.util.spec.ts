import { describe, expect, it } from 'vitest';
import type { CapabilityObservation } from '../models/compatibility.model';
import {
  CURRENT_ABI_VERSION,
  CURRENT_CORE_VERSION,
  exportCompatibilityManifest,
  isObservationOutdated,
  mergeObservationsIdempotently,
  parseAndValidateCompatibilityManifest,
  summarizeCompatibility,
} from './compatibility.util';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

function makeObs(overrides: Partial<CapabilityObservation> = {}): CapabilityObservation {
  return {
    romSha256: HASH_A,
    coreVersion: CURRENT_CORE_VERSION,
    abiVersion: CURRENT_ABI_VERSION,
    profileRevision: 'rev-1',
    capability: 'boot',
    method: 'automated',
    result: 'VERIFIED',
    evidenceRef: 'e2e/desktop/local-rom/gameplay/firered-gameplay.spec.ts',
    observedAt: '2026-12-15T12:00:00Z',
    scope: 'default',
    ...overrides,
  };
}

describe('Game Compatibility Center (ADV-01)', () => {
  it('ADV-01-T01: keeps distinct ROM hashes separated even with identical filenames', () => {
    const observations = [
      makeObs({ romSha256: HASH_A, result: 'VERIFIED' }),
      makeObs({ romSha256: HASH_B, result: 'PARTIAL' }),
    ];

    expect(summarizeCompatibility(HASH_A, observations).status).toBe('verified');
    expect(summarizeCompatibility(HASH_B, observations).status).toBe('partial');
  });

  it('ADV-01-T02: marks observations outdated on core/ABI upgrade without deleting history', () => {
    const oldObs = makeObs({ coreVersion: 'mgba-0.10.4', abiVersion: 'abi-v3' });
    expect(isObservationOutdated(oldObs)).toBe(true);

    const summary = summarizeCompatibility(HASH_A, [oldObs]);
    expect(summary.outdatedCount).toBe(1);
    expect(summary.verifiedCount).toBe(1);
    expect(summary.status).toBe('partial');
  });

  it('ADV-01-T03: rejects malformed JSON, unknown capability IDs, missing VERIFIED evidence and deduplicates re-imports', () => {
    expect(() => parseAndValidateCompatibilityManifest('{not-json')).toThrow(/malformado/);

    expect(() =>
      parseAndValidateCompatibilityManifest(
        JSON.stringify({
          schemaVersion: 1,
          observations: [makeObs({ capability: 'unknown-cap' as never })],
        }),
      ),
    ).toThrow(/desconhecida/);

    expect(() =>
      parseAndValidateCompatibilityManifest(
        JSON.stringify({
          schemaVersion: 1,
          observations: [makeObs({ result: 'VERIFIED', evidenceRef: ' ' })],
        }),
      ),
    ).toThrow(/evidenceRef/);

    const obs = makeObs();
    const manifest = exportCompatibilityManifest([obs]);
    const parsed = parseAndValidateCompatibilityManifest(JSON.stringify(manifest));
    const merged = mergeObservationsIdempotently([obs], parsed.observations);
    expect(merged).toHaveLength(1);
  });
});
