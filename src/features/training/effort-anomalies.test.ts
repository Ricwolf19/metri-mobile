import { describe, expect, it } from 'vitest';

import {
  currentAnomalies,
  effortAnomalies,
  exerciseAnomalies,
  liveEffortNote,
  topSet,
  underCalled,
  wentHarder,
} from './effort-anomalies';
import { rateSessions, rateSets, type RatedSession } from './strength';

const DAY = 86_400_000;
const TODAY = new Date(2026, 11, 21, 18).getTime();

/** A set as `kg × reps`, with its effort: a number is the reserve, 'F' failure, none unrated. */
type Spec = [number, number, (number | 'F')?];

const reading =
  (at: Date) =>
  ([weightKg, reps, effort]: Spec) => ({
    weightKg,
    reps,
    rir: typeof effort === 'number' ? effort : null,
    isFailure: effort === 'F',
    createdAt: at,
  });

const session = (daysAgo: number, ...sets: Spec[]): RatedSession => {
  const at = new Date(TODAY - daysAgo * DAY);
  return rateSessions([
    { logId: `d${daysAgo}`, startedAt: at, completedAt: at, sets: sets.map(reading(at)) },
  ])[0];
};

const sets = (...specs: Spec[]) => rateSets(specs.map(reading(new Date(TODAY))));

describe('topSet', () => {
  it('is the heaviest, then the most reps, then the first logged', () => {
    expect(topSet(sets([60, 8, 2], [70, 5, 2], [70, 6, 1]))).toMatchObject({
      weightKg: 70,
      reps: 6,
    });
    expect(topSet(sets([70, 6, 3], [70, 6, 1]))).toMatchObject({ ordinal: 0 });
    expect(topSet([])).toBeNull();
  });
});

describe('underCalled', () => {
  const [a] = sets([100, 8, 2]);
  it('flags more load at as many reps and no less in reserve', () => {
    expect(underCalled(a, sets([102.5, 8, 2])[0])).toBe(true);
    expect(underCalled(a, sets([102.5, 9, 3])[0])).toBe(true);
    // More reps at the same weight, the reserve held.
    expect(underCalled(a, sets([100, 10, 2])[0])).toBe(true);
  });

  it('reads a reserve that went down, or fewer reps, as coherent', () => {
    expect(underCalled(a, sets([102.5, 8, 1])[0])).toBe(false);
    expect(underCalled(a, sets([102.5, 7, 2])[0])).toBe(false);
    expect(underCalled(a, sets([100, 8, 2])[0])).toBe(false);
  });

  it('never reads a set to failure or a "5+" as the low call, nor an unrated set', () => {
    expect(underCalled(sets([100, 8, 'F'])[0], sets([102.5, 8, 'F'])[0])).toBe(false);
    expect(underCalled(sets([100, 8, 5])[0], sets([102.5, 8, 5])[0])).toBe(false);
    expect(underCalled(sets([100, 8])[0], sets([102.5, 8, 2])[0])).toBe(false);
  });

  it('leaves a new rep range alone', () => {
    expect(underCalled(sets([100, 5, 2])[0], sets([102.5, 12, 2])[0])).toBe(false);
  });
});

describe('wentHarder', () => {
  it('flags fewer reps and less in reserve at the same load, past normal variation', () => {
    expect(wentHarder(sets([100, 8, 2])[0], sets([100, 6, 1])[0])).toBe(true);
    expect(wentHarder(sets([100, 8, 2])[0], sets([97.5, 6, 'F'])[0])).toBe(true);
  });

  it('reads a heavier set, or one that kept its reserve, as coherent', () => {
    expect(wentHarder(sets([100, 8, 2])[0], sets([105, 6, 1])[0])).toBe(false);
    expect(wentHarder(sets([100, 8, 2])[0], sets([100, 7, 2])[0])).toBe(false);
  });

  it('ignores a dip inside normal variation', () => {
    // A long set: 36 @4 (40 to failure) → 35 @3 (38) is under 3 % of the estimate.
    expect(wentHarder(sets([20, 36, 4])[0], sets([20, 35, 3])[0])).toBe(false);
    expect(wentHarder(sets([100, 8, 3])[0], sets([100, 7, 2])[0])).toBe(true);
  });
});

describe('exerciseAnomalies', () => {
  it("finds the owner's case once it repeats: more load, the same RIR, three sessions", () => {
    const history = [
      session(14, [100, 8, 2], [100, 8, 2]),
      session(7, [102.5, 8, 2], [102.5, 8, 2]),
      session(0, [105, 8, 2], [105, 7, 2]),
    ];
    const [found, ...rest] = exerciseAnomalies('bench', history);
    expect(rest).toEqual([]);
    expect(found).toMatchObject({ exerciseId: 'bench', kind: 'underestimated', severity: 'low' });
    expect(found.sessions.map((s) => s.logId)).toEqual(['d14', 'd7', 'd0']);
    expect(found.sessions[2].top).toEqual({ weightKg: 105, reps: 8, rir: 2 });
  });

  it('waits for the pattern: one incoherent pair is not a finding', () => {
    expect(
      exerciseAnomalies('bench', [session(7, [100, 8, 2]), session(0, [102.5, 8, 2])]),
    ).toEqual([]);
  });

  it('calls a longer run medium', () => {
    const history = [
      session(21, [100, 8, 2]),
      session(14, [102.5, 8, 2]),
      session(7, [105, 8, 2]),
      session(0, [107.5, 8, 3]),
    ];
    expect(exerciseAnomalies('bench', history)[0]).toMatchObject({ severity: 'medium' });
  });

  it('breaks the run on a layoff past three weeks', () => {
    const history = [session(40, [100, 8, 2]), session(10, [102.5, 8, 2]), session(3, [105, 8, 2])];
    expect(exerciseAnomalies('bench', history)).toEqual([]);
  });

  it('reads coherent progression as nothing', () => {
    const history = [session(14, [100, 8, 3]), session(7, [102.5, 8, 2]), session(0, [105, 8, 1])];
    expect(exerciseAnomalies('bench', history)).toEqual([]);
  });

  it('finds sessions going harder at no more load', () => {
    const history = [session(14, [100, 8, 2]), session(7, [100, 7, 1]), session(0, [97.5, 6, 'F'])];
    expect(exerciseAnomalies('squat', history).map((a) => a.kind)).toEqual(['harder']);
  });

  it('finds every set far from failure for sessions spanning more than a deload week', () => {
    const easy = (d: number) => session(d, [60, 10, 4], [60, 10, 5]);
    expect(exerciseAnomalies('row', [easy(14), easy(7), easy(0)]).map((a) => a.kind)).toEqual([
      'tooLight',
    ]);
    // A deload week: three easy sessions inside a week.
    expect(exerciseAnomalies('row', [easy(6), easy(3), easy(0)])).toEqual([]);
    // One set closer to failure breaks it.
    expect(
      exerciseAnomalies('row', [easy(14), session(7, [60, 10, 4], [60, 10, 3]), easy(0)]),
    ).toEqual([]);
  });

  it('finds every set to failure for three weeks, unless the plan asks for it', () => {
    const fail = (d: number) => session(d, [60, 10, 'F'], [60, 9, 'F']);
    const history = [fail(28), fail(21), fail(14), fail(7), fail(0)];
    expect(exerciseAnomalies('curl', history)).toMatchObject([
      { kind: 'alwaysFailure', severity: 'low' },
    ]);
    expect(exerciseAnomalies('curl', history, { failureByDesign: true })).toEqual([]);
    // Four sessions, but in two weeks.
    expect(exerciseAnomalies('curl', [fail(13), fail(9), fail(4), fail(0)])).toEqual([]);
  });

  it('skips unrated sessions rather than reading them as failure', () => {
    const history = [
      session(21, [60, 10]),
      session(14, [60, 10]),
      session(7, [60, 10]),
      session(0, [60, 10]),
    ];
    expect(exerciseAnomalies('curl', history)).toEqual([]);
  });
});

describe('effortAnomalies and currentAnomalies', () => {
  const under = [session(28, [100, 8, 2]), session(21, [102.5, 8, 2]), session(14, [105, 8, 2])];
  it('orders medium before low, then newest first', () => {
    const map = new Map([
      ['a', under],
      ['b', [session(9, [50, 8, 2]), session(5, [52.5, 8, 2]), session(2, [55, 8, 2])]],
      [
        'c',
        [
          session(30, [80, 8, 2]),
          session(25, [82.5, 8, 2]),
          session(20, [85, 8, 2]),
          session(16, [87.5, 8, 2]),
        ],
      ],
    ]);
    expect(effortAnomalies(map).map((a) => a.exerciseId)).toEqual(['c', 'b', 'a']);
  });

  it('keeps only a pattern that reaches the newest session, inside the window', () => {
    const fixed = [...under, session(7, [107.5, 8, 1])];
    const now = TODAY;
    expect(currentAnomalies(new Map([['a', under]]), { now, withinDays: 28 })).toHaveLength(1);
    expect(currentAnomalies(new Map([['a', fixed]]), { now, withinDays: 28 })).toEqual([]);
    expect(currentAnomalies(new Map([['a', under]]), { now, withinDays: 7 })).toEqual([]);
  });
});

describe('liveEffortNote', () => {
  const last = { at: TODAY - 7 * DAY, sets: sets([100, 8, 2], [100, 8, 2], [100, 8, 2]) };

  it('names the newest set that did more at no less reserve', () => {
    expect(liveEffortNote(last, sets([102.5, 8, 2]), TODAY)).toEqual({
      kind: 'underestimated',
      setNumber: 1,
      before: { weightKg: 100, reps: 8, rir: 2 },
      now: { weightKg: 102.5, reps: 8, rir: 2 },
    });
    expect(liveEffortNote(last, sets([102.5, 8, 1], [100, 9, 2]), TODAY)).toMatchObject({
      setNumber: 2,
    });
  });

  it('says a session going harder only once two sets read so', () => {
    expect(liveEffortNote(last, sets([100, 6, 1]), TODAY)).toBeNull();
    expect(liveEffortNote(last, sets([100, 6, 1], [100, 6, 0]), TODAY)).toEqual({
      kind: 'harder',
      sets: 2,
    });
  });

  it('is quiet on a coherent set, with no last time, or after a layoff', () => {
    expect(liveEffortNote(last, sets([102.5, 8, 1]), TODAY)).toBeNull();
    expect(liveEffortNote(null, sets([102.5, 8, 2]), TODAY)).toBeNull();
    expect(
      liveEffortNote({ ...last, at: TODAY - 30 * DAY }, sets([102.5, 8, 2]), TODAY),
    ).toBeNull();
  });
});
