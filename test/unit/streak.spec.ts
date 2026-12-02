import { describe, expect, it } from 'vitest';
import { effectiveStreak, recordGoalMet } from '../../src/modules/progress/streak.js';

const empty = { currentStreak: 0, longestStreak: 0, lastActiveDate: null };

describe('streaks', () => {
  it('starts at 1 and increments on consecutive days (month boundary too)', () => {
    let s = recordGoalMet(empty, '2026-11-30');
    expect(s.currentStreak).toBe(1);
    s = recordGoalMet(s, '2026-12-01');
    s = recordGoalMet(s, '2026-12-02');
    expect(s.currentStreak).toBe(3);
    expect(s.longestStreak).toBe(3);
  });

  it('is idempotent for the same day and resets after a gap but keeps the longest', () => {
    let s = recordGoalMet(recordGoalMet(empty, '2026-12-01'), '2026-12-02');
    expect(recordGoalMet(s, '2026-12-02')).toBe(s);
    s = recordGoalMet(s, '2026-12-05');
    expect(s.currentStreak).toBe(1);
    expect(s.longestStreak).toBe(2);
  });

  it('shows a broken streak as 0', () => {
    const s = recordGoalMet(empty, '2026-12-01');
    expect(effectiveStreak(s, '2026-12-02')).toBe(1);
    expect(effectiveStreak(s, '2026-12-03')).toBe(0);
  });
});
