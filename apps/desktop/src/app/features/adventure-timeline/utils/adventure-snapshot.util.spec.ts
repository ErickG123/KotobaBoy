import { describe, expect, it } from 'vitest';
import { parseAdventureSnapshotReference } from './adventure-snapshot.util';

describe('adventure snapshot reference', () => {
  it('parses a bounded local slot reference', () => {
    expect(
      parseAdventureSnapshotReference(
        JSON.stringify({ action: 'saved', slotId: 'slot-3', savedAt: '1733400000000000000' }),
      ),
    ).toEqual({ slotId: 'slot-3', savedAt: '1733400000000000000' });
  });

  it('rejects malformed, traversal and oversized references', () => {
    expect(parseAdventureSnapshotReference('not json')).toBeNull();
    expect(
      parseAdventureSnapshotReference(JSON.stringify({ slotId: '../slot-1', savedAt: '1' })),
    ).toBeNull();
    expect(
      parseAdventureSnapshotReference(
        JSON.stringify({ slotId: 'slot-1', savedAt: '1'.repeat(40) }),
      ),
    ).toBeNull();
  });
});
