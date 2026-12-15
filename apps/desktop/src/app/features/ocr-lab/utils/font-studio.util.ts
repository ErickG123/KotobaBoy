import type {
  FontAtlasSummary,
  FontGlyphMatch,
  FontGlyphSample,
  GlyphReviewState,
  VersionedCharTable,
} from '../models/font-studio.model';

const FINGERPRINT_GRID_SIZE = 8;
const FINGERPRINT_BIT_COUNT = FINGERPRINT_GRID_SIZE * FINGERPRINT_GRID_SIZE;
const FINGERPRINT_HEX_LENGTH = FINGERPRINT_BIT_COUNT / 4;

/** Computes a deterministic 64-bit binary grid fingerprint (16 hex chars) from grayscale/binary pixels. */
export function computeGlyphFingerprint(
  pixels: ReadonlyArray<number> | Uint8Array,
  width: number,
  height: number,
): string {
  if (width <= 0 || height <= 0 || pixels.length < width * height) {
    throw new Error('Dimensões inválidas para gerar fingerprint de glifo.');
  }

  let total = 0;
  const totalPixels = width * height;
  for (let i = 0; i < totalPixels; i += 1) {
    total += pixels[i] ?? 0;
  }
  const threshold = total / totalPixels;

  let bits = 0n;
  for (let gy = 0; gy < FINGERPRINT_GRID_SIZE; gy += 1) {
    const sy0 = Math.floor((gy * height) / FINGERPRINT_GRID_SIZE);
    const sy1 = Math.max(sy0 + 1, Math.floor(((gy + 1) * height) / FINGERPRINT_GRID_SIZE));
    for (let gx = 0; gx < FINGERPRINT_GRID_SIZE; gx += 1) {
      const sx0 = Math.floor((gx * width) / FINGERPRINT_GRID_SIZE);
      const sx1 = Math.max(sx0 + 1, Math.floor(((gx + 1) * width) / FINGERPRINT_GRID_SIZE));
      let cellSum = 0;
      let cellCount = 0;
      for (let y = sy0; y < sy1; y += 1) {
        for (let x = sx0; x < sx1; x += 1) {
          cellSum += pixels[y * width + x] ?? 0;
          cellCount += 1;
        }
      }
      const cellMean = cellCount > 0 ? cellSum / cellCount : 0;
      const bitIndex = BigInt(gy * FINGERPRINT_GRID_SIZE + gx);
      if (cellMean < threshold) {
        bits |= 1n << bitIndex;
      }
    }
  }

  return bits.toString(16).padStart(FINGERPRINT_HEX_LENGTH, '0');
}

/** Exact Hamming distance between two equal-length hexadecimal fingerprints. */
export function hammingDistanceHex(a: string, b: string): number {
  if (a.length !== b.length || a.length === 0) {
    throw new Error('Fingerprints incompatíveis para cálculo de distância de Hamming.');
  }
  let distance = 0;
  for (let i = 0; i < a.length; i += 1) {
    const na = Number.parseInt(a[i], 16);
    const nb = Number.parseInt(b[i], 16);
    if (Number.isNaN(na) || Number.isNaN(nb)) {
      throw new Error('Fingerprint hexadecimal inválido.');
    }
    let xor = na ^ nb;
    while (xor !== 0) {
      distance += xor & 1;
      xor >>= 1;
    }
  }
  return distance;
}

/** Extracts exact Unicode code points without normalizing or collapsing dakuten/handakuten/small kana. */
export function exactCodePoints(text: string): string[] {
  return Array.from(text).map(
    (char) => `U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`,
  );
}

/** Creates a glyph sample record with exact code points and explicit review state. */
export function createFontGlyphSample(params: {
  id: string;
  romSha256: string;
  gameProfileId: string | null;
  character: string;
  bitmapWidth: number;
  bitmapHeight: number;
  fingerprintHex: string;
  reviewState: GlyphReviewState;
  variantNote?: string;
  createdAt?: string;
}): FontGlyphSample {
  return {
    id: params.id,
    romSha256: params.romSha256,
    gameProfileId: params.gameProfileId,
    character: params.character,
    unicodeCodePoints: exactCodePoints(params.character),
    bitmapWidth: params.bitmapWidth,
    bitmapHeight: params.bitmapHeight,
    fingerprintHex: params.fingerprintHex,
    reviewState: params.reviewState,
    variantNote: params.variantNote ?? '',
    createdAt: params.createdAt ?? new Date().toISOString(),
  };
}

/**
 * Matches a query fingerprint against an atlas with explicit abstention.
 * Never collapses dakuten/handakuten/small kana; ignores rejected samples.
 */
export function matchGlyphWithAbstention(
  queryFingerprintHex: string,
  atlas: ReadonlyArray<FontGlyphSample>,
  maxDistanceRatio = 0.25,
  minMargin = 2,
): FontGlyphMatch {
  const candidates = atlas.filter((sample) => sample.reviewState !== 'rejected');
  if (candidates.length === 0) {
    return {
      sampleId: null,
      character: null,
      hammingDistance: FINGERPRINT_BIT_COUNT,
      bitCount: FINGERPRINT_BIT_COUNT,
      normalizedScore: 0,
      marginToSecondBest: 0,
      abstained: true,
      abstentionReason: 'Nenhuma amostra ativa no atlas de glifos.',
    };
  }

  const scored = candidates
    .map((sample) => ({
      sample,
      distance: hammingDistanceHex(queryFingerprintHex, sample.fingerprintHex),
    }))
    .sort((a, b) => a.distance - b.distance);

  const best = scored[0];
  const secondDistinct = scored.find((entry) => entry.sample.character !== best.sample.character);
  const margin = secondDistinct ? secondDistinct.distance - best.distance : FINGERPRINT_BIT_COUNT;
  const maxAllowedDistance = Math.floor(FINGERPRINT_BIT_COUNT * maxDistanceRatio);
  const normalizedScore = Math.max(0, 1 - best.distance / FINGERPRINT_BIT_COUNT);

  if (best.distance > maxAllowedDistance) {
    return {
      sampleId: best.sample.id,
      character: null,
      hammingDistance: best.distance,
      bitCount: FINGERPRINT_BIT_COUNT,
      normalizedScore,
      marginToSecondBest: margin,
      abstained: true,
      abstentionReason: `Distância de Hamming (${best.distance}) acima do limiar (${maxAllowedDistance}).`,
    };
  }

  if (secondDistinct && margin < minMargin) {
    return {
      sampleId: best.sample.id,
      character: null,
      hammingDistance: best.distance,
      bitCount: FINGERPRINT_BIT_COUNT,
      normalizedScore,
      marginToSecondBest: margin,
      abstained: true,
      abstentionReason: `Margem ambígua entre "${best.sample.character}" e "${secondDistinct.sample.character}" (${margin} < ${minMargin}).`,
    };
  }

  return {
    sampleId: best.sample.id,
    character: best.sample.character,
    hammingDistance: best.distance,
    bitCount: FINGERPRINT_BIT_COUNT,
    normalizedScore,
    marginToSecondBest: margin,
    abstained: false,
    abstentionReason: null,
  };
}

/** Serializes a versioned character table preserving exact Unicode code points. */
export function exportVersionedCharTable(
  romSha256: string,
  fontVersion: string,
  entries: Record<string, string>,
): string {
  const payload: VersionedCharTable = {
    schemaVersion: 1,
    romSha256,
    fontVersion,
    preservedVariants: 'exact-code-points-no-dakuten-collapse',
    entries: { ...entries },
  };
  return JSON.stringify(payload, null, 2);
}

/** Parses and validates a versioned character table JSON string. */
export function importVersionedCharTable(rawJson: string): VersionedCharTable {
  const parsed: unknown = JSON.parse(rawJson);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as { schemaVersion?: unknown }).schemaVersion !== 1 ||
    typeof (parsed as { romSha256?: unknown }).romSha256 !== 'string' ||
    typeof (parsed as { fontVersion?: unknown }).fontVersion !== 'string' ||
    !(parsed as { entries?: unknown }).entries ||
    typeof (parsed as { entries?: unknown }).entries !== 'object'
  ) {
    throw new Error('Tabela de caracteres versionada inválida.');
  }

  const record = parsed as VersionedCharTable;
  const cleanEntries: Record<string, string> = {};
  for (const [code, value] of Object.entries(record.entries)) {
    if (typeof value === 'string') {
      cleanEntries[code] = value;
    }
  }

  return {
    schemaVersion: 1,
    romSha256: record.romSha256,
    fontVersion: record.fontVersion,
    preservedVariants: 'exact-code-points-no-dakuten-collapse',
    entries: cleanEntries,
  };
}

/** Summarizes atlas review status without fabricating holdout accuracy. */
export function summarizeFontAtlas(samples: ReadonlyArray<FontGlyphSample>): FontAtlasSummary {
  let reviewedSamples = 0;
  let unreviewedSamples = 0;
  let syntheticSamples = 0;
  let rejectedSamples = 0;

  for (const sample of samples) {
    if (sample.reviewState === 'human_reviewed') reviewedSamples += 1;
    else if (sample.reviewState === 'unreviewed') unreviewedSamples += 1;
    else if (sample.reviewState === 'synthetic') syntheticSamples += 1;
    else if (sample.reviewState === 'rejected') rejectedSamples += 1;
  }

  return {
    totalSamples: samples.length,
    reviewedSamples,
    unreviewedSamples,
    syntheticSamples,
    rejectedSamples,
    holdoutEvaluated: false,
    accuracyClaimStatus: 'not_evaluated_without_reviewed_holdout',
  };
}
