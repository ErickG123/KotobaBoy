import { describe, expect, it } from 'vitest';
import type { CompanionMessage } from '../models/companion.model';
import {
  companionHistoryKey,
  readCompanionHistory,
  writeCompanionHistory,
} from './companion-history.util';

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => items.delete(key),
    setItem: (key, value) => items.set(key, value),
  };
}

function message(id: number): CompanionMessage {
  return {
    id: String(id),
    role: 'user',
    text: `question-${id}`,
    citations: [],
    suggestions: [],
  };
}

describe('companion history utility', () => {
  it('scopes history keys by learner profile and game', () => {
    expect(companionHistoryKey('learner-a', 'a'.repeat(64))).not.toBe(
      companionHistoryKey('learner-b', 'a'.repeat(64)),
    );
    expect(companionHistoryKey('learner-a', 'a'.repeat(64))).not.toBe(
      companionHistoryKey('learner-a', 'b'.repeat(64)),
    );
  });

  it('persists at most the latest 50 messages and tolerates malformed storage', () => {
    const storage = memoryStorage();
    const key = companionHistoryKey('learner', 'a'.repeat(64));
    expect(
      writeCompanionHistory(
        storage,
        key,
        Array.from({ length: 55 }, (_, index) => message(index)),
      ),
    ).toBe(true);
    expect(readCompanionHistory(storage, key)).toHaveLength(50);
    expect(readCompanionHistory(storage, key)[0]?.id).toBe('5');
    storage.setItem(key, '{broken');
    expect(readCompanionHistory(storage, key)).toEqual([]);
  });

  it('rejects oversized messages and refuses writes above the storage budget', () => {
    const storage = memoryStorage();
    const key = companionHistoryKey('learner', 'a'.repeat(64));
    const tooLarge = { ...message(1), text: 'x'.repeat(21_000) };
    storage.setItem(key, JSON.stringify([tooLarge, message(2)]));
    expect(readCompanionHistory(storage, key).map((item) => item.id)).toEqual(['2']);
    expect(
      writeCompanionHistory(
        storage,
        key,
        Array.from({ length: 30 }, (_, index) => ({
          ...message(index),
          text: 'x'.repeat(20_000),
        })),
      ),
    ).toBe(false);
  });

  it('rejects persisted citations with routes outside the local allowlist', () => {
    const storage = memoryStorage();
    const key = companionHistoryKey('learner', 'a'.repeat(64));
    storage.setItem(
      key,
      JSON.stringify([
        {
          ...message(1),
          citations: [
            {
              label: 'malicious',
              route: 'javascript:alert(1)',
              queryParams: {},
              sourceType: 'dialog',
            },
          ],
        },
      ]),
    );
    expect(readCompanionHistory(storage, key)).toEqual([]);
  });

  it('keeps bounded local-provider metadata and rejects unknown providers', () => {
    const storage = memoryStorage();
    const key = companionHistoryKey('learner', 'a'.repeat(64));
    const localAnswer: CompanionMessage = {
      ...message(1),
      role: 'assistant',
      text: 'resposta local',
      provider: 'ollama-local',
      model: 'qwen2.5:3b',
      providerVersion: 'ollama-api-chat/prompt-v1',
    };
    expect(writeCompanionHistory(storage, key, [localAnswer])).toBe(true);
    expect(readCompanionHistory(storage, key)).toEqual([localAnswer]);

    storage.setItem(key, JSON.stringify([{ ...localAnswer, provider: 'remote-unknown' }]));
    expect(readCompanionHistory(storage, key)).toEqual([]);
  });

  it('measures the budget in UTF-8 bytes for Japanese history', () => {
    const storage = memoryStorage();
    const key = companionHistoryKey('learner', 'a'.repeat(64));
    const messages = Array.from({ length: 10 }, (_, index) => ({
      ...message(index),
      text: '日'.repeat(20_000),
    }));
    expect(writeCompanionHistory(storage, key, messages)).toBe(false);
  });
});
