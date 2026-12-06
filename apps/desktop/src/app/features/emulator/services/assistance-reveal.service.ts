import { Injectable, signal } from '@angular/core';
import type {
  AssistanceRevealEvent,
  AssistanceRevealKind,
  AssistanceRevealReason,
} from '../models/assistance-reveal.model';
import type { AssistanceLevel } from '../../../shared/models/preferences.model';

const STORAGE_KEY = 'kotobaboy.study.reveal-history.v1';
const MAX_EVENTS = 1_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRevealEvent(value: unknown): value is AssistanceRevealEvent {
  if (!isRecord(value)) return false;
  const candidate = value;
  return (
    typeof candidate['id'] === 'string' &&
    typeof candidate['captureId'] === 'string' &&
    typeof candidate['kind'] === 'string' &&
    ['furigana', 'vocabulary', 'grammar', 'translation', 'listening-answer'].includes(
      candidate['kind'],
    ) &&
    typeof candidate['targetKey'] === 'string' &&
    typeof candidate['assistanceLevel'] === 'number' &&
    Number.isInteger(candidate['assistanceLevel']) &&
    candidate['assistanceLevel'] >= 0 &&
    candidate['assistanceLevel'] <= 4 &&
    typeof candidate['occurredAt'] === 'number' &&
    Number.isFinite(candidate['occurredAt']) &&
    typeof candidate['reason'] === 'string' &&
    [
      'token-selection',
      'sentence-selection',
      'level-change',
      'immersion-toggle',
      'challenge-answer',
    ].includes(candidate['reason']) &&
    candidate['consented'] === true
  );
}

function loadEvents(): AssistanceRevealEvent[] {
  try {
    const serialized = localStorage.getItem(STORAGE_KEY);
    if (!serialized) return [];
    const value: unknown = JSON.parse(serialized);
    return Array.isArray(value) ? value.filter(isRevealEvent).slice(-MAX_EVENTS) : [];
  } catch {
    return [];
  }
}

@Injectable({ providedIn: 'root' })
export class AssistanceRevealService {
  readonly events = signal(loadEvents());

  record(
    captureId: string,
    kind: AssistanceRevealKind,
    targetKey: string,
    assistanceLevel: AssistanceLevel,
    reason: AssistanceRevealReason,
  ): void {
    if (!captureId || captureId.length > 160 || !targetKey || targetKey.length > 160) return;
    const id = `${captureId}:${kind}:${targetKey}:${assistanceLevel}`;
    if (this.events().some((event) => event.id === id)) return;
    const event: AssistanceRevealEvent = {
      id,
      captureId,
      kind,
      targetKey,
      assistanceLevel,
      occurredAt: Date.now(),
      reason,
      consented: true,
    };
    const next = [...this.events(), event].slice(-MAX_EVENTS);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      this.events.set(next);
    } catch {
      // Storage failure leaves no persisted or in-memory history event.
    }
  }

  clear(): void {
    this.events.set([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Keep the in-memory history cleared when browser storage is unavailable.
    }
  }
}
