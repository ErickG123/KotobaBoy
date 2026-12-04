export type LearningObjective = 'vocabulary' | 'verbs' | 'grammar' | 'reading';
export type ChallengeBand = 'gentle' | 'balanced' | 'stretch';

export interface CorpusToken {
  surface: string;
  dictionaryVersion: string;
  startByte: number;
  endByte: number;
  startUtf16: number;
  endUtf16: number;
  lemma: string | null;
  reading: string | null;
  partOfSpeech: string | null;
  conjugationType: string | null;
  conjugationForm: string | null;
  grammarHints: Array<{ ruleId: string; descriptionPtBr: string; rulesetVersion: string }>;
  estimatedJlpt: string | null;
}

export interface GameCorpusAnalysis {
  gameSha256: string;
  totalDialogCount: number;
  sampledDialogCount: number;
  correctedDialogCount: number;
  rawDialogCount: number;
  textCharacterCount: number;
  periodStart: number | null;
  periodEnd: number | null;
  sampleLimit: number;
  textLimit: number;
  sampleTruncated: boolean;
  dictionaryVersion: string;
  grammarRulesetVersion: string;
  tokens: CorpusToken[];
}

export interface RecommendationProfile {
  id: string;
  name: string;
  createdAt: number;
}

export interface RecommendationKnowledgeEstimate {
  item: { itemType: string; lemma: string; reading: string | null; senseKey: string | null };
  dimension: string;
  status: string;
}

export interface GameCorpusMetrics {
  tokenCount: number;
  distinctSurfaceCount: number;
  distinctLemmaCount: number;
  kanjiCharacterCount: number;
  kanaCharacterCount: number;
  jlptUnknownTokenCount: number;
  grammarPatternCount: number;
  unknownContentTokenCount: number;
  unknownContentTokens: Array<{
    key: string;
    surface: string;
    lemma: string;
    reading: string | null;
    count: number;
  }>;
  knownTokenCoverage: number | null;
  knownTypeCoverage: number | null;
  eligibleTokenCount: number;
  eligibleTypeCount: number;
}

export interface GameRecommendation {
  gameSha256: string;
  objective: LearningObjective;
  challenge: ChallengeBand;
  score: number;
  reasons: string[];
}

export interface GameRecommendationSnapshot {
  schemaVersion: 1;
  analysisAlgorithmVersion: 'game-corpus-v1';
  recommendationAlgorithmVersion: 'game-recommendation-v1';
  exportedAt: number;
  corpus: GameCorpusAnalysis;
  knowledge: {
    profileId: string;
    estimates: RecommendationKnowledgeEstimate[];
  } | null;
  settings: { objective: LearningObjective; challenge: ChallengeBand };
  metrics: GameCorpusMetrics;
  recommendation: GameRecommendation | null;
}
