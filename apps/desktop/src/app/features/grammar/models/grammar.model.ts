export interface GrammarExample {
  japanese: string;
  notePtBr: string;
}

export interface GrammarPattern {
  id: string;
  title: string;
  form: string;
  explanationPtBr: string;
  conditionsPtBr: string;
  register: string;
  referenceUrl: string;
  jlptEstimate: string | null;
  examples: GrammarExample[];
}

export interface PatternComparison {
  id: string;
  title: string;
  patternIds: string[];
  summaryPtBr: string;
}

export interface MorphologicalSpan {
  startByte: number;
  endByte: number;
  startUtf16: number;
  endUtf16: number;
  tokenStart: number;
  tokenEnd: number;
}

export interface GrammarMatch {
  patternId: string;
  span: MorphologicalSpan;
  original: string;
  expansionProposal: string | null;
  alternativesPtBr: string[];
  certainty: string;
  rulesetVersion: string;
}

export interface GrammarToken {
  surface: string;
  dictionaryVersion: string;
  startUtf16: number;
  endUtf16: number;
  lemma: string | null;
  reading: string | null;
  partOfSpeech: string | null;
  conjugationType: string | null;
  conjugationForm: string | null;
}

export interface GrammarAnalysis {
  rulesetVersion: string;
  tokens: GrammarToken[];
  matches: GrammarMatch[];
  patterns: GrammarPattern[];
  comparisons: PatternComparison[];
}

export interface GrammarNote {
  id: string;
  patternId: string;
  originalText: string;
  expandedText: string;
  reading: string;
  exampleText: string;
  annotation: string;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GrammarDisplaySegment {
  text: string;
  highlighted: boolean;
}

export interface GrammarNotebookImportResult {
  mergedNotes: GrammarNote[];
  importedCount: number;
  skippedCount: number;
}
