import type { AdventureSnapshotReference } from '../models/adventure-timeline.model';

export function parseAdventureSnapshotReference(detail: string): AdventureSnapshotReference | null {
  try {
    const value: unknown = JSON.parse(detail);
    if (typeof value !== 'object' || value === null) return null;
    const reference = value as Record<string, unknown>;
    const slotId = reference['slotId'];
    const savedAt = reference['savedAt'];
    if (
      !isSlotId(slotId) ||
      typeof savedAt !== 'string' ||
      savedAt.length === 0 ||
      savedAt.length > 22 ||
      !/^\d+$/u.test(savedAt) ||
      BigInt(savedAt) > 8_640_000_000_000_000_000_000n
    ) {
      return null;
    }
    return { slotId, savedAt };
  } catch {
    return null;
  }
}

function isSlotId(value: unknown): value is AdventureSnapshotReference['slotId'] {
  return (
    value === 'slot-1' ||
    value === 'slot-2' ||
    value === 'slot-3' ||
    value === 'slot-4' ||
    value === 'slot-5'
  );
}
