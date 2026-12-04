export interface CompanionDialog {
  id: number;
  rawText: string;
  correctedText: string | null;
  capturedAt: number;
}

export interface CompanionProfile {
  id: string;
  name: string;
  createdAt: number;
}

export interface CompanionToken {
  surface: string;
  lemma: string | null;
  reading: string | null;
  partOfSpeech: string | null;
  grammarHints: Array<{ ruleId: string; descriptionPtBr: string; rulesetVersion: string }>;
}

export interface CompanionDictionaryWord {
  forms: string[];
  glosses: Array<{ language: string; definitions: string[] }>;
}

export interface CompanionCitation {
  label: string;
  route: string;
  queryParams: Record<string, string | number>;
  sourceType: 'dialog' | 'dictionary' | 'grammar' | 'story-context';
}

export interface CompanionMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations: CompanionCitation[];
  suggestions: CompanionToken[];
}

export interface CompanionContextBundle {
  dialogIds: number[];
  text: string;
}
