import type { CompanionMessage } from '../models/companion.model';

const MAX_HISTORY_MESSAGES = 50;
const MAX_HISTORY_BYTES = 512 * 1024;

export function companionHistoryKey(profileId: string, gameSha256: string): string {
  return `kotobaboy.companion.history.v1.${profileId}.${gameSha256}`;
}

export function readCompanionHistory(storage: Storage, key: string): CompanionMessage[] {
  try {
    const serialized = storage.getItem(key);
    if (!serialized || new TextEncoder().encode(serialized).byteLength > MAX_HISTORY_BYTES)
      return [];
    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isCompanionMessage).slice(-MAX_HISTORY_MESSAGES);
  } catch {
    return [];
  }
}

export function writeCompanionHistory(
  storage: Storage,
  key: string,
  messages: CompanionMessage[],
): boolean {
  try {
    if (!messages.every(isCompanionMessage)) return false;
    const serialized = JSON.stringify(messages.slice(-MAX_HISTORY_MESSAGES));
    if (new TextEncoder().encode(serialized).byteLength > MAX_HISTORY_BYTES) return false;
    storage.setItem(key, serialized);
    return true;
  } catch {
    return false;
  }
}

function isCompanionMessage(value: unknown): value is CompanionMessage {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as Record<string, unknown>;
  return (
    typeof message['id'] === 'string' &&
    message['id'].length <= 128 &&
    (message['role'] === 'user' || message['role'] === 'assistant') &&
    typeof message['text'] === 'string' &&
    message['text'].length <= 20_000 &&
    (message['provider'] === undefined ||
      message['provider'] === 'deterministic' ||
      message['provider'] === 'ollama-local') &&
    (message['model'] === undefined ||
      (typeof message['model'] === 'string' && message['model'].length <= 120)) &&
    (message['providerVersion'] === undefined ||
      (typeof message['providerVersion'] === 'string' &&
        message['providerVersion'].length <= 120)) &&
    Array.isArray(message['citations']) &&
    message['citations'].length <= 32 &&
    message['citations'].every(isCompanionCitation) &&
    Array.isArray(message['suggestions']) &&
    message['suggestions'].length <= 32 &&
    message['suggestions'].every(isCompanionToken)
  );
}

function isCompanionCitation(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const citation = value as Record<string, unknown>;
  const queryParams = citation['queryParams'];
  return (
    typeof citation['label'] === 'string' &&
    citation['label'].length <= 200 &&
    (citation['route'] === '/analysis' ||
      citation['route'] === '/vocabulary' ||
      citation['route'] === '/grammar') &&
    typeof queryParams === 'object' &&
    queryParams !== null &&
    Object.entries(queryParams).every(
      ([key, item]) =>
        (key === 'gameSha256' || key === 'dialogId') &&
        (typeof item === 'string' || typeof item === 'number'),
    ) &&
    ['dialog', 'dictionary', 'grammar', 'story-context'].includes(String(citation['sourceType']))
  );
}

function isCompanionToken(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const token = value as Record<string, unknown>;
  return (
    typeof token['surface'] === 'string' &&
    token['surface'].length <= 200 &&
    (token['lemma'] === null || typeof token['lemma'] === 'string') &&
    (token['reading'] === null || typeof token['reading'] === 'string') &&
    (token['partOfSpeech'] === null || typeof token['partOfSpeech'] === 'string') &&
    Array.isArray(token['grammarHints']) &&
    token['grammarHints'].length <= 32 &&
    token['grammarHints'].every((hint: unknown) => {
      if (typeof hint !== 'object' || hint === null) return false;
      const fields = hint as Record<string, unknown>;
      return (
        typeof fields['ruleId'] === 'string' &&
        typeof fields['descriptionPtBr'] === 'string' &&
        typeof fields['rulesetVersion'] === 'string'
      );
    })
  );
}
