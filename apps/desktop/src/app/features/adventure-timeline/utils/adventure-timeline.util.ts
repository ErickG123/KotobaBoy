import type { AdventureEvent, AdventureTimelineGroup } from '../models/adventure-timeline.model';

export function groupAdventureEventsBySessionAndDay(
  events: readonly AdventureEvent[],
): AdventureTimelineGroup[] {
  const groups = new Map<string, AdventureEvent[]>();
  for (const event of events) {
    const date = new Date(event.occurredAt * 1000);
    const dayKey = [date.getFullYear(), date.getMonth(), date.getDate()].join('-');
    const key = (event.sessionId ?? 'no-session') + ':' + dayKey;
    const group = groups.get(key) ?? [];
    group.push(event);
    groups.set(key, group);
  }

  return [...groups.entries()].map(([key, groupedEvents]) => {
    const first = groupedEvents[0];
    const dateLabel = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' }).format(
      (first?.occurredAt ?? 0) * 1000,
    );
    const sessionId = first?.sessionId;
    return {
      key,
      label: sessionId
        ? 'Sessão ' + sessionId.slice(-8) + ' · ' + dateLabel
        : 'Sem sessão · ' + dateLabel,
      events: groupedEvents,
    };
  });
}
