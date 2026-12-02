import type { ReviewRating, WordLearningState } from '../../generated/prisma/enums.js';

/**
 * Spaced-repetition scheduler (SM-2 style, fully deterministic, no AI).
 *
 * Self-graded ratings map to SM-2 quality: AGAIN=1, HARD=3, GOOD=4, EASY=5.
 * - quality < 3 (AGAIN): lapse; repetitions reset, relearn tomorrow-ish (interval 0 → due in 10 min)
 * - first success: 1 day (EASY: 3 days); second success: 6 days (EASY: 8); then interval * ease.
 * - HARD multiplies the interval by 1.2 instead of ease; EASY adds a 1.3 bonus.
 */
export interface SrsState {
  state: WordLearningState;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
}

export interface SrsResult extends SrsState {
  dueAt: Date;
}

export const INITIAL_SRS_STATE: SrsState = {
  state: 'NEW',
  easeFactor: 2.5,
  intervalDays: 0,
  repetitions: 0,
  lapses: 0,
};

const MIN_EASE = 1.3;
const MAX_INTERVAL_DAYS = 365;
const MASTERED_INTERVAL_DAYS = 60;
const RELEARN_DELAY_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const QUALITY: Record<ReviewRating, number> = { AGAIN: 1, HARD: 3, GOOD: 4, EASY: 5 };

export function scheduleReview(
  current: SrsState,
  rating: ReviewRating,
  now: Date = new Date(),
): SrsResult {
  const quality = QUALITY[rating];
  // Standard SM-2 ease update, clamped.
  const ease = Math.max(
    MIN_EASE,
    round2(current.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))),
  );

  if (rating === 'AGAIN') {
    return {
      state: current.state === 'NEW' ? 'LEARNING' : 'RELEARNING',
      easeFactor: ease,
      intervalDays: 0,
      repetitions: 0,
      lapses: current.lapses + (current.state === 'NEW' || current.state === 'LEARNING' ? 0 : 1),
      dueAt: new Date(now.getTime() + RELEARN_DELAY_MS),
    };
  }

  const repetitions = current.repetitions + 1;
  let interval: number;
  if (repetitions === 1) interval = rating === 'EASY' ? 3 : 1;
  else if (repetitions === 2) interval = rating === 'EASY' ? 8 : 6;
  else {
    const base = Math.max(current.intervalDays, 1);
    const factor = rating === 'HARD' ? 1.2 : rating === 'EASY' ? ease * 1.3 : ease;
    interval = Math.round(base * factor);
  }
  interval = Math.min(MAX_INTERVAL_DAYS, Math.max(1, interval));

  return {
    state:
      interval >= MASTERED_INTERVAL_DAYS ? 'MASTERED' : repetitions < 2 ? 'LEARNING' : 'REVIEW',
    easeFactor: ease,
    intervalDays: interval,
    repetitions,
    lapses: current.lapses,
    dueAt: new Date(now.getTime() + interval * DAY_MS),
  };
}

/** What each button would do, for UI labels ("Again <10m", "Good 6d"). */
export function previewIntervals(
  current: SrsState,
  now: Date = new Date(),
): Record<ReviewRating, { intervalDays: number; dueAt: Date }> {
  const ratings: ReviewRating[] = ['AGAIN', 'HARD', 'GOOD', 'EASY'];
  return Object.fromEntries(
    ratings.map((rating) => {
      const next = scheduleReview(current, rating, now);
      return [rating, { intervalDays: next.intervalDays, dueAt: next.dueAt }];
    }),
  ) as Record<ReviewRating, { intervalDays: number; dueAt: Date }>;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
