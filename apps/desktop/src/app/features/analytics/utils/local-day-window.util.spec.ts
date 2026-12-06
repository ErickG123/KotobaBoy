import { describe, expect, it } from 'vitest';
import { createLocalDayWindows } from './local-day-window.util';

describe('createLocalDayWindows', () => {
  it('builds consecutive calendar windows across the spring DST transition', () => {
    const windows = createLocalDayWindows(3, 'America/New_York', Date.UTC(2026, 2, 9, 16));
    expect(windows.map((window) => window.localDay)).toEqual([
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
    ]);
    const transitionDay = windows[1];
    if (!transitionDay) throw new Error('spring transition window missing');
    expect(transitionDay.endAt - transitionDay.startAt).toBe(23 * 60 * 60);
    expect(windows[0]?.endAt).toBe(transitionDay.startAt);
    expect(transitionDay.endAt).toBe(windows[2]?.startAt);
  });

  it('preserves the 25-hour fall DST day and clips the current day at now', () => {
    const now = Date.UTC(2026, 10, 2, 18);
    const windows = createLocalDayWindows(2, 'America/New_York', now);
    const transitionDay = windows[0];
    const currentDay = windows[1];
    if (!transitionDay || !currentDay) throw new Error('fall transition windows missing');
    expect(transitionDay.localDay).toBe('2026-11-01');
    expect(transitionDay.endAt - transitionDay.startAt).toBe(25 * 60 * 60);
    expect(currentDay.endAt).toBe(Math.floor(now / 1000) + 1);
  });

  it('handles non-UTC offsets and rejects invalid periods or timezones', () => {
    const windows = createLocalDayWindows(1, 'Asia/Tokyo', Date.UTC(2026, 0, 2, 3));
    expect(windows[0]?.localDay).toBe('2026-01-02');
    expect(windows[0]?.startAt).toBe(Date.UTC(2026, 0, 1, 15) / 1000);
    expect(() => createLocalDayWindows(0, 'UTC', Date.now())).toThrow(RangeError);
    expect(() => createLocalDayWindows(1, 'Invalid/Timezone', Date.now())).toThrow(RangeError);
  });
});
