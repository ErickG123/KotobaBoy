import { describe, expect, it } from 'vitest';
import { nextMobileSchedule } from './mobile-study-scheduling.util';

describe('nextMobileSchedule', () => {
  it('matches the desktop four-grade interval schedule', () => {
    expect(nextMobileSchedule(0, 0, 2_500, 0, 100)).toEqual({
      dueAt: 700,
      intervalDays: 0,
      repetitions: 0,
      easeMilli: 2_300,
    });
    expect(nextMobileSchedule(0, 0, 2_500, 2, 100)).toEqual({
      dueAt: 86_500,
      intervalDays: 1,
      repetitions: 1,
      easeMilli: 2_500,
    });
    expect(nextMobileSchedule(3, 2, 2_500, 3, 100).intervalDays).toBe(11);
  });
});
