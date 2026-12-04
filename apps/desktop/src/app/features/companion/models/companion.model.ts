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
  provider?: 'deterministic' | 'ollama-local';
  model?: string;
  providerVersion?: string;
  citations: CompanionCitation[];
  suggestions: CompanionToken[];
}

export interface CompanionLocalTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface CompanionLocalChatResult {
  text: string;
  model: string;
  providerVersion: string;
}

export interface CompanionLocalChatChunk {
  requestId: string;
  text: string;
}

export interface PendingCompanionLocalRequest {
  requestId: string;
  model: string;
  gameSha256: string;
  profileId: string | null;
  dialogId: number;
  question: string;
  turns: CompanionLocalTurn[];
  citations: CompanionCitation[];
}

export interface CompanionContextBundle {
  dialogIds: number[];
  text: string;
}
