import { describe, expect, it } from 'vitest';
import {
  INITIAL_SRS_STATE,
  previewIntervals,
  scheduleReview,
} from '../../src/modules/review/scheduler.js';

const NOW = new Date('2026-12-02T00:00:00Z');
const DAY = 86_400_000;

describe('scheduleReview (SM-2 style)', () => {
  it('first GOOD review schedules 1 day, second 6 days, then grows by ease', () => {
    const first = scheduleReview(INITIAL_SRS_STATE, 'GOOD', NOW);
    expect(first.intervalDays).toBe(1);
    expect(first.dueAt.getTime() - NOW.getTime()).toBe(DAY);

    const second = scheduleReview(first, 'GOOD', NOW);
    expect(second.intervalDays).toBe(6);

    const third = scheduleReview(second, 'GOOD', NOW);
    expect(third.intervalDays).toBe(Math.round(6 * third.easeFactor));
    expect(third.state).toBe('REVIEW');
  });

  it('AGAIN resets repetitions, counts a lapse for reviewed words and is due in 10 minutes', () => {
    const reviewed = {
      ...scheduleReview(scheduleReview(INITIAL_SRS_STATE, 'GOOD', NOW), 'GOOD', NOW),
    };
    const lapsed = scheduleReview(reviewed, 'AGAIN', NOW);
    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.state).toBe('RELEARNING');
    expect(lapsed.dueAt.getTime() - NOW.getTime()).toBe(10 * 60 * 1000);
  });

  it('never lets ease drop below 1.3', () => {
    let state = INITIAL_SRS_STATE;
    for (let i = 0; i < 20; i++) state = scheduleReview(state, 'AGAIN', NOW);
    expect(state.easeFactor).toBeGreaterThanOrEqual(1.3);
  });

  it('EASY gives longer intervals than GOOD, HARD shorter', () => {
    const base = scheduleReview(scheduleReview(INITIAL_SRS_STATE, 'GOOD', NOW), 'GOOD', NOW);
    const hard = scheduleReview(base, 'HARD', NOW).intervalDays;
    const good = scheduleReview(base, 'GOOD', NOW).intervalDays;
    const easy = scheduleReview(base, 'EASY', NOW).intervalDays;
    expect(hard).toBeLessThan(good);
    expect(good).toBeLessThan(easy);
  });

  it('caps the interval at 365 days and marks long intervals as MASTERED', () => {
    const state = {
      state: 'REVIEW' as const,
      easeFactor: 2.5,
      intervalDays: 300,
      repetitions: 9,
      lapses: 0,
    };
    const next = scheduleReview(state, 'EASY', NOW);
    expect(next.intervalDays).toBe(365);
    expect(next.state).toBe('MASTERED');
  });

  it('previewIntervals returns one entry per rating', () => {
    const preview = previewIntervals(INITIAL_SRS_STATE, NOW);
    expect(Object.keys(preview).sort()).toEqual(['AGAIN', 'EASY', 'GOOD', 'HARD']);
    expect(preview.GOOD.intervalDays).toBe(1);
  });
});
