import type {
  CapabilityKey,
  CapabilityObservation,
  CapabilityResult,
  CompatibilityManifestV1,
  CompatibilitySummary,
  ObservationMethod,
} from '../models/compatibility.model';

export const CURRENT_CORE_VERSION = 'mgba-0.10.5';
export const CURRENT_ABI_VERSION = 'abi-v4';

const VALID_CAPABILITIES = new Set<CapabilityKey>([
  'boot',
  'video',
  'input',
  'audio_pcm',
  'audio_audible',
  'saves',
  'rewind',
  'ocr',
  'dialogue_detection',
  'memory_read',
  'tiles',
  'glyphs',
  'nlp',
  'translation',
  'performance',
]);

const VALID_RESULTS = new Set<CapabilityResult>([
  'VERIFIED',
  'PARTIAL',
  'FAILED',
  'UNKNOWN',
  'UNSUPPORTED',
]);

const VALID_METHODS = new Set<ObservationMethod>(['automated', 'manual', 'native']);

export function isObservationOutdated(
  obs: CapabilityObservation,
  currentCore = CURRENT_CORE_VERSION,
  currentAbi = CURRENT_ABI_VERSION,
): boolean {
  return obs.coreVersion !== currentCore || obs.abiVersion !== currentAbi;
}

export function observationKey(obs: CapabilityObservation): string {
  return `${obs.romSha256}|${obs.capability}|${obs.coreVersion}|${obs.abiVersion}|${obs.observedAt}`;
}

export function mergeObservationsIdempotently(
  existing: CapabilityObservation[],
  incoming: CapabilityObservation[],
): CapabilityObservation[] {
  const map = new Map<string, CapabilityObservation>();
  for (const item of existing) {
    map.set(observationKey(item), item);
  }
  for (const item of incoming) {
    map.set(observationKey(item), item);
  }
  return Array.from(map.values());
}

export function summarizeCompatibility(
  romSha256: string,
  observations: CapabilityObservation[],
  currentCore = CURRENT_CORE_VERSION,
  currentAbi = CURRENT_ABI_VERSION,
): CompatibilitySummary {
  const matching = observations.filter((o) => o.romSha256 === romSha256);
  if (matching.length === 0) {
    return {
      romSha256,
      verifiedCount: 0,
      partialCount: 0,
      failedCount: 0,
      unknownCount: 0,
      outdatedCount: 0,
      status: 'unknown',
    };
  }

  let verifiedCount = 0;
  let partialCount = 0;
  let failedCount = 0;
  let unknownCount = 0;
  let outdatedCount = 0;

  for (const obs of matching) {
    if (isObservationOutdated(obs, currentCore, currentAbi)) {
      outdatedCount += 1;
    }
    if (obs.result === 'VERIFIED') verifiedCount += 1;
    else if (obs.result === 'PARTIAL') partialCount += 1;
    else if (obs.result === 'FAILED') failedCount += 1;
    else unknownCount += 1;
  }

  const status: CompatibilitySummary['status'] =
    failedCount > 0
      ? 'failed'
      : partialCount > 0 || outdatedCount > 0
        ? 'partial'
        : verifiedCount > 0
          ? 'verified'
          : 'unknown';

  return {
    romSha256,
    verifiedCount,
    partialCount,
    failedCount,
    unknownCount,
    outdatedCount,
    status,
  };
}

export function exportCompatibilityManifest(
  observations: CapabilityObservation[],
  coreVersion = CURRENT_CORE_VERSION,
  abiVersion = CURRENT_ABI_VERSION,
): CompatibilityManifestV1 {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    coreVersion,
    abiVersion,
    observations: observations.map((obs) => ({
      ...obs,
      evidenceRef: obs.evidenceRef.replace(/^[A-Za-z]:\\Users\\[^\\]+/i, '<user>'),
    })),
  };
}

export function parseAndValidateCompatibilityManifest(rawJson: string): CompatibilityManifestV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Manifesto de compatibilidade inválido: JSON malformado.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Manifesto de compatibilidade inválido.');
  }
  const obj = parsed as Partial<CompatibilityManifestV1>;
  if (obj.schemaVersion !== 1 || !Array.isArray(obj.observations)) {
    throw new Error('Versão ou estrutura de manifesto incompatível (esperado schemaVersion=1).');
  }

  for (const obs of obj.observations) {
    if (!obs || typeof obs !== 'object') {
      throw new Error('Observação inválida no manifesto.');
    }
    if (!/^[a-f0-9]{64}$/i.test(obs.romSha256 ?? '')) {
      throw new Error(`SHA-256 de ROM inválido: ${String(obs.romSha256)}`);
    }
    if (!VALID_CAPABILITIES.has(obs.capability)) {
      throw new Error(`Capacidade desconhecida no manifesto: ${String(obs.capability)}`);
    }
    if (!VALID_RESULTS.has(obs.result)) {
      throw new Error(`Resultado desconhecido no manifesto: ${String(obs.result)}`);
    }
    if (!VALID_METHODS.has(obs.method)) {
      throw new Error(`Método desconhecido no manifesto: ${String(obs.method)}`);
    }
    if (obs.result === 'VERIFIED' && (!obs.evidenceRef || !obs.evidenceRef.trim())) {
      throw new Error(`Observação VERIFIED para ${obs.capability} exige evidenceRef.`);
    }
  }

  return {
    schemaVersion: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    coreVersion: typeof obj.coreVersion === 'string' ? obj.coreVersion : CURRENT_CORE_VERSION,
    abiVersion: typeof obj.abiVersion === 'string' ? obj.abiVersion : CURRENT_ABI_VERSION,
    observations: mergeObservationsIdempotently([], obj.observations),
  };
}
