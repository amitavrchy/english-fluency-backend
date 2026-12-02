/**
 * Streak rules (deterministic): a day counts when the learner met their daily goal.
 * Dates are local calendar dates as 'YYYY-MM-DD' strings in the learner's timezone.
 */
export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
}

function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Record that the goal was met on `today`. Idempotent for the same day. */
export function recordGoalMet(state: StreakState, today: string): StreakState {
  if (state.lastActiveDate === today) return state;
  const continues =
    state.lastActiveDate !== null && dayNumber(today) - dayNumber(state.lastActiveDate) === 1;
  const currentStreak = continues ? state.currentStreak + 1 : 1;
  return {
    currentStreak,
    longestStreak: Math.max(state.longestStreak, currentStreak),
    lastActiveDate: today,
  };
}

/** Streak value to display on `today`: it is broken if more than one day has been missed. */
export function effectiveStreak(state: StreakState, today: string): number {
  if (state.lastActiveDate === null) return 0;
  return dayNumber(today) - dayNumber(state.lastActiveDate) <= 1 ? state.currentStreak : 0;
}
