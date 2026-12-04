import { describe, expect, it } from 'vitest';
import type { AdventureEvent } from '../models/adventure-timeline.model';
import { groupAdventureEventsBySessionAndDay } from './adventure-timeline.util';

function event(eventId: string, sessionId: string | null, occurredAt: number): AdventureEvent {
  return {
    eventId,
    eventType: 'dialog',
    gameSha256: 'a'.repeat(64),
    sessionId,
    profileId: null,
    dialogId: null,
    title: eventId,
    detail: '',
    occurredAt,
  };
}

describe('groupAdventureEventsBySessionAndDay', () => {
  it('separates sessions on the same local day and keeps unscoped history distinct', () => {
    const groups = groupAdventureEventsBySessionAndDay([
      event('one-later', 'app-game-one', 1_764_800_100),
      event('one-earlier', 'app-game-one', 1_764_800_000),
      event('two', 'app-game-two', 1_764_800_100),
      event('global', null, 1_764_800_100),
    ]);

    expect(groups).toHaveLength(3);
    expect(groups[0]?.events.map((entry) => entry.eventId)).toEqual(['one-later', 'one-earlier']);
    expect(groups[1]?.events.map((entry) => entry.eventId)).toEqual(['two']);
    expect(groups[2]?.events.map((entry) => entry.eventId)).toEqual(['global']);
    expect(groups[0]?.label).toContain('Sessão game-one');
    expect(groups[2]?.label).toContain('Sem sessão');
  });
});
