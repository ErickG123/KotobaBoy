export type GlyphReviewState = 'synthetic' | 'unreviewed' | 'human_reviewed' | 'rejected';

export interface FontGlyphSample {
  id: string;
  romSha256: string;
  gameProfileId: string | null;
  character: string;
  unicodeCodePoints: string[];
  bitmapWidth: number;
  bitmapHeight: number;
  fingerprintHex: string;
  reviewState: GlyphReviewState;
  variantNote: string;
  createdAt: string;
}

export interface FontGlyphMatch {
  sampleId: string | null;
  character: string | null;
  hammingDistance: number;
  bitCount: number;
  normalizedScore: number;
  marginToSecondBest: number;
  abstained: boolean;
  abstentionReason: string | null;
}

export interface VersionedCharTable {
  schemaVersion: 1;
  romSha256: string;
  fontVersion: string;
  preservedVariants: 'exact-code-points-no-dakuten-collapse';
  entries: Record<string, string>;
}

export interface FontAtlasSummary {
  totalSamples: number;
  reviewedSamples: number;
  unreviewedSamples: number;
  syntheticSamples: number;
  rejectedSamples: number;
  holdoutEvaluated: boolean;
  accuracyClaimStatus: 'not_evaluated_without_reviewed_holdout';
}
