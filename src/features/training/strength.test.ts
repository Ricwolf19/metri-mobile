import { describe, expect, it } from 'vitest';

import {
  bestStrength,
  comparable,
  comparableGain,
  isLoadless,
  rateSet,
  rateSessions,
  recordEstimate,
  strengthOf,
  trendEstimate,
  type SetReading,
} from './strength';

const AT = new Date(2026, 10, 24, 18);

const reading = (over: Partial<SetReading> = {}): SetReading => ({
  weightKg: 100,
  reps: 5,
  rir: null,
  isFailure: false,
  createdAt: AT,
  ...over,
});

const rated = (over: Partial<SetReading> = {}) => rateSet(reading(over));

describe('rateSet', () => {
  it('reads failure as 0 in reserve, whatever reserve was stored with it', () => {
    expect(rated({ isFailure: true, rir: 2 })).toMatchObject({ rir: 0, logged: true, n: 5 });
  });

  it('reads a stored reserve as is, and 5 or more as the open end "5+"', () => {
    expect(rated({ rir: 2 })).toMatchObject({ rir: 2, logged: true, open: false, n: 7 });
    expect(rated({ rir: 5 })).toMatchObject({ rir: 5, open: true });
    // An older build or an import may have written more: the same "5+".
    expect(rated({ rir: 8 })).toMatchObject({ rir: 5, open: true, n: 10 });
  });

  it('reads a legacy RPE as 10 − RPE where no reserve was stored', () => {
    expect(rated({ rpe: 8 })).toMatchObject({ rir: 2, logged: true, open: false });
    expect(rated({ rpe: 4 })).toMatchObject({ rir: 5, open: true });
  });

  it('reads nothing as if to failure, and says it was not rated', () => {
    expect(rated()).toMatchObject({ rir: 0, logged: false, open: false, n: 5 });
  });

  it('keeps the sets of a session in the order they were logged', () => {
    const [session] = rateSessions([
      {
        logId: 'l1',
        startedAt: AT,
        completedAt: null,
        sets: [reading({ weightKg: 100 }), reading({ weightKg: 90 })],
      },
    ]);
    expect(session.sets.map((s) => s.weightKg)).toEqual([100, 90]);
    expect(session).toMatchObject({ startedAt: AT.getTime(), finishedAt: AT.getTime() });
  });
});

describe('the index', () => {
  it('is Epley on the reps to failure, a single being the weight itself', () => {
    expect(strengthOf(140, 1)).toBe(140);
    expect(strengthOf(100, 7)).toBeCloseTo(123.33, 2);
  });

  it('has nothing to say about body-weight kit', () => {
    expect(isLoadless('bodyweight')).toBe(true);
    expect(isLoadless('band')).toBe(true);
    expect(isLoadless('barbell')).toBe(false);
    expect(isLoadless(null)).toBe(false);
  });
});

describe('gates', () => {
  it('claims a max only to 12 reps to failure and 3 in reserve', () => {
    expect(recordEstimate(rated({ reps: 12, isFailure: true }))).not.toBeNull();
    expect(recordEstimate(rated({ reps: 13, isFailure: true }))).toBeNull();
    expect(recordEstimate(rated({ reps: 5, rir: 3 }))).not.toBeNull();
    expect(recordEstimate(rated({ reps: 5, rir: 4 }))).toBeNull();
  });

  it('reads a trend to 20 reps to failure and 4 in reserve', () => {
    expect(trendEstimate(rated({ reps: 16, rir: 4 }))).not.toBeNull();
    expect(trendEstimate(rated({ reps: 17, rir: 4 }))).toBeNull();
    expect(trendEstimate(rated({ reps: 20, isFailure: true }))).not.toBeNull();
    expect(trendEstimate(rated({ reps: 21, isFailure: true }))).toBeNull();
  });

  it('refuses the open end, an empty bar of numbers and body weight', () => {
    for (const gate of [recordEstimate, trendEstimate]) {
      expect(gate(rated({ rir: 5 }))).toBeNull();
      expect(gate(rated({ weightKg: 0, isFailure: true }))).toBeNull();
      expect(gate(rated({ isFailure: true }), true)).toBeNull();
    }
  });

  it('lets an unrated set through: read as if to failure, it can only read low', () => {
    expect(recordEstimate(rated({ reps: 8 }))).toBeCloseTo(100 * (1 + 8 / 30), 9);
  });
});

describe('bestStrength and comparable', () => {
  it('prefers rated sets: once one says how hard it was, the unrated ones are ignored', () => {
    const best = bestStrength([rated({ reps: 10 }), rated({ reps: 5, rir: 1 })], trendEstimate);
    expect(best).toMatchObject({ n: 6, rir: 1, logged: true });
    expect(bestStrength([rated({ reps: 10 })], trendEstimate)).toMatchObject({ logged: false });
    expect(bestStrength([rated({ rir: 5 })], trendEstimate)).toBeNull();
  });

  it('compares only like with like: rated with rated, ±3 reps to failure, ±2 in reserve', () => {
    const base = { n: 8, rir: 2, logged: true };
    expect(comparable(base, { n: 11, rir: 0, logged: true })).toBe(true);
    expect(comparable(base, { n: 12, rir: 2, logged: true })).toBe(false);
    expect(comparable(base, { n: 8, rir: 5, logged: true })).toBe(false);
    expect(comparable(base, { n: 8, rir: 2, logged: false })).toBe(false);
  });

  it('a gain is read only between readings that compare', () => {
    const then = { s: 100, n: 8, rir: 2, logged: true };
    expect(comparableGain({ s: 104, n: 8, rir: 2, logged: true }, then)).toBeCloseTo(0.04, 9);
    expect(comparableGain({ s: 104, n: 3, rir: 0, logged: true }, then)).toBeNull();
    expect(comparableGain(null, then)).toBeNull();
  });
});
