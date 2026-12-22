import { describe, expect, it } from 'vitest';

import { marksByDate } from '@/features/nutrition/day-marks';
import { dateFromKey } from '@/features/training/dates';
import { EXERCISE_SEEDS } from '@/features/training/exercises.seed';
import type { LoadedSet, MuscleIndex } from '@/features/training/muscle-load';
import { METRI_FOUNDATIONS } from '@/features/training/programs/metri-foundations';

import {
  closedPeriodOn,
  highlightsNote,
  inboxMessages,
  kcalOff,
  longestPlannedGap,
  notTraining,
  proteinLow,
  volumeHigh,
  volumeNone,
  weighIn,
  type InboxInputs,
} from './rules';

/** A Wednesday; its week starts Monday 2026-11-30. */
const TODAY = '2026-12-02';
const MONDAY = '2026-11-30';

const index: MuscleIndex = new Map([
  ['bench', { primary: ['chest'], secondary: ['triceps', 'front_delts'], category: 'chest' }],
  ['squat', { primary: ['quads', 'glutes'], secondary: ['adductors'], category: 'legs' }],
  ['curl', { primary: ['biceps'], secondary: null, category: 'arms' }],
  ['row', { primary: ['lats', 'mid_back'], secondary: ['biceps', 'rear_delts'], category: 'back' }],
]);

/** `n` working sets of `exerciseId` at 10:00 on `day`. */
const sets = (exerciseId: string, day: string, n: number): LoadedSet[] =>
  Array.from({ length: n }, () => ({
    exerciseId,
    reps: 8,
    weightKg: 60,
    rir: 2,
    isFailure: false,
    at: dateFromKey(day).getTime() + 10 * 3_600_000,
  }));

const food = (date: string, kcal: number, proteinG = 150) => ({
  date,
  meal: 'lunch' as const,
  kcal,
  proteinG,
  carbsG: 0,
  fatG: 0,
  fiberG: 0,
});

const inputs = (over: Partial<InboxInputs> = {}): InboxInputs => ({
  today: TODAY,
  program: null,
  lastSessionOn: null,
  lastMarkOn: null,
  sets: [],
  index,
  phase: null,
  food: [],
  lastWeighInOn: null,
  ...over,
});

/** Mon / Wed / Fri, enrolled long ago. */
const MWF = { startedOn: '2026-10-01', weekdays: [2, 4, 6], exerciseIds: [], plannedSets: [] };
const PHASE = { startDate: '2026-10-01', targetKcal: 2000, proteinG: 150 };

describe('longestPlannedGap', () => {
  it.each([
    [[], 0],
    [[4], 7],
    [[2, 4, 6], 3],
    [[2, 5], 4],
    [[1, 2, 3, 4, 5, 6, 7], 1],
    [[6, 2, 4, 2], 3],
  ])('%j rests at most %i days', (weekdays, gap) => {
    expect(longestPlannedGap(weekdays)).toBe(gap);
  });
});

describe('not training', () => {
  it('speaks on a training day once the gap passes what the plan rests', () => {
    expect(notTraining(inputs({ program: MWF, lastSessionOn: '2026-11-27' }))).toEqual({
      id: `not-training:${MONDAY}`,
      date: TODAY,
      rule: 'not-training',
      days: 5,
      plannedToday: true,
    });
  });

  it('stays quiet through ordinary rest', () => {
    expect(notTraining(inputs({ program: MWF, lastSessionOn: '2026-11-30' }))).toBeNull();
  });

  // Monday and Thursday: Thursday to Monday is four days off by design.
  it("never calls the plan's own rest a lapse", () => {
    const program = { ...MWF, weekdays: [2, 5] };
    const monday = { today: '2026-11-30', program };
    expect(notTraining(inputs({ ...monday, lastSessionOn: '2026-11-26' }))).toBeNull();
    expect(notTraining(inputs({ ...monday, lastSessionOn: '2026-11-23' }))).toMatchObject({
      days: 7,
    });
  });

  it('speaks the day after a training day too', () => {
    const program = { ...MWF, weekdays: [3] };
    expect(notTraining(inputs({ program, lastSessionOn: '2026-11-24' }))).toMatchObject({
      days: 8,
      plannedToday: false,
    });
  });

  it('waits for a training day, or the one after it', () => {
    const program = { ...MWF, weekdays: [6] };
    expect(notTraining(inputs({ program, lastSessionOn: '2026-11-13' }))).toBeNull();
  });

  it('counts from the start of a program never trained', () => {
    const program = { ...MWF, startedOn: '2026-11-25' };
    expect(notTraining(inputs({ program, lastSessionOn: '2026-10-01' }))).toMatchObject({
      days: 7,
    });
  });

  // The first steps' "Log your first workout" already asks: "7 days since your last
  // session" to someone who never had one was a second, wrong voice.
  it('stays quiet before a first session', () => {
    const program = { ...MWF, startedOn: '2026-11-25' };
    expect(notTraining(inputs({ program, lastSessionOn: null }))).toBeNull();
    expect(
      notTraining(inputs({ program, lastSessionOn: null, lastMarkOn: '2026-11-25' })),
    ).toBeNull();
  });

  // The calendar takes a past day trained without a log, a rest, a sick day: the
  // lifter's word on the day, so the lapse counts from it.
  it("counts from the lifter's own last mark on the calendar", () => {
    const lapsed = { program: MWF, lastSessionOn: '2026-11-20' };
    expect(notTraining(inputs({ ...lapsed, lastMarkOn: '2026-11-30' }))).toBeNull();
    expect(notTraining(inputs({ ...lapsed, lastMarkOn: '2026-11-27' }))).toMatchObject({
      days: 5,
    });
    // A mark older than the last session changes nothing.
    expect(notTraining(inputs({ ...lapsed, lastMarkOn: '2026-11-10' }))).toMatchObject({
      days: 12,
    });
  });

  it('needs a program with a schedule', () => {
    expect(notTraining(inputs({ lastSessionOn: '2026-10-01' }))).toBeNull();
    const unscheduled = { ...MWF, weekdays: [] };
    expect(notTraining(inputs({ program: unscheduled, lastSessionOn: '2026-10-01' }))).toBeNull();
  });
});

describe('too much volume', () => {
  it("names a muscle past the week's target, as the Metrics bars count it", () => {
    const week = [...sets('bench', MONDAY, 11), ...sets('bench', '2026-12-01', 10)];
    expect(volumeHigh(inputs({ sets: week }))).toEqual({
      id: `volume-high:${MONDAY}`,
      date: TODAY,
      rule: 'volume-high',
      muscles: ['chest'],
      topSets: 21,
    });
  });

  it('keeps the top of the range in it', () => {
    expect(volumeHigh(inputs({ sets: sets('bench', MONDAY, 20) }))).toBeNull();
  });

  it('counts this week only', () => {
    expect(volumeHigh(inputs({ sets: sets('bench', '2026-11-29', 30) }))).toBeNull();
  });

  it('lists every muscle past it, most sets first', () => {
    const week = [...sets('bench', MONDAY, 22), ...sets('squat', MONDAY, 21)];
    expect(volumeHigh(inputs({ sets: week }))).toMatchObject({
      muscles: ['chest', 'quads', 'glutes'],
      topSets: 22,
    });
  });

  // Foundations' phase 1 asks four sets of every exercise on each of its three days from
  // week 2: 24 for the triceps and the hamstrings. Done as written, that is the plan.
  it("never calls metri's own prescription too much, only past it", () => {
    const catalog: MuscleIndex = new Map(
      EXERCISE_SEEDS.map((e) => [
        e.id,
        { primary: e.primaryMuscles, secondary: e.secondaryMuscles, category: e.category },
      ]),
    );
    const phase1 = METRI_FOUNDATIONS.routines[0];
    const week2 = phase1.days.map((day) =>
      day.exercises.map((slot) => ({
        exerciseId: slot.exerciseId,
        sets: slot.weeks[1].setGroups?.reduce((n, g) => n + g.sets, 0) ?? slot.weeks[1].sets,
      })),
    );
    const days = [MONDAY, '2026-12-01', TODAY];
    const logged = week2.flatMap((day, i) =>
      day.flatMap((slot) => sets(slot.exerciseId, days[i], slot.sets)),
    );
    const week = inputs({ index: catalog, sets: logged });
    // The bars alone call it past the target.
    expect(volumeHigh(week)).toMatchObject({
      muscles: expect.arrayContaining(['triceps', 'hamstrings']),
    });
    const program = { ...MWF, plannedSets: week2.flat() };
    expect(volumeHigh({ ...week, program })).toBeNull();
    // A fourth session's triceps work is past the plan too.
    expect(
      volumeHigh({ ...week, program, sets: [...logged, ...sets('skullcrusher', TODAY, 4)] }),
    ).toMatchObject({ muscles: ['triceps'], topSets: 28 });
  });
});

describe('a planned muscle left untrained', () => {
  const program = { ...MWF, exerciseIds: ['bench', 'squat', 'curl'] };

  it('names the primary movers of the phase that got no set in two weeks', () => {
    expect(volumeNone(inputs({ program, sets: sets('bench', MONDAY, 5) }))).toEqual({
      id: `volume-none:${MONDAY}`,
      date: TODAY,
      rule: 'volume-none',
      muscles: ['biceps', 'quads', 'glutes'],
      days: 14,
    });
  });

  it('counts a set that trained it as a secondary mover', () => {
    const plan = { ...MWF, exerciseIds: ['curl'] };
    expect(volumeNone(inputs({ program: plan, sets: sets('row', MONDAY, 3) }))).toBeNull();
  });

  it('reads two weeks back, no further', () => {
    const plan = { ...MWF, exerciseIds: ['bench', 'curl'] };
    const window = [...sets('bench', MONDAY, 3), ...sets('curl', '2026-11-17', 3)];
    expect(volumeNone(inputs({ program: plan, sets: window }))).toMatchObject({
      muscles: ['biceps'],
    });
  });

  it('waits for two weeks of the program and for some training', () => {
    const young = { ...program, startedOn: '2026-11-22' };
    expect(volumeNone(inputs({ program: young, sets: sets('bench', MONDAY, 5) }))).toBeNull();
    expect(volumeNone(inputs({ program, sets: [] }))).toBeNull();
    expect(volumeNone(inputs({ sets: sets('bench', MONDAY, 5) }))).toBeNull();
  });
});

describe('calories against the phase', () => {
  const days = ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28'];

  it("speaks when the logged days' average is more than 15 % over", () => {
    expect(kcalOff(inputs({ phase: PHASE, food: days.map((d) => food(d, 2400)) }))).toEqual({
      id: `kcal-off:${MONDAY}`,
      date: TODAY,
      rule: 'kcal-off',
      averageKcal: 2400,
      targetKcal: 2000,
      days: 4,
      // The three days after them hold nothing: unknown, and said.
      unknownDays: 3,
    });
  });

  it('and under', () => {
    const eaten = days.map((d) => food(d, 1600));
    expect(kcalOff(inputs({ phase: PHASE, food: eaten }))).toMatchObject({ averageKcal: 1600 });
  });

  it('stays quiet within 15 %', () => {
    expect(kcalOff(inputs({ phase: PHASE, food: days.map((d) => food(d, 2250)) }))).toBeNull();
  });

  it('needs four logged days of the seven before today, none before the phase', () => {
    const three = days.slice(1).map((d) => food(d, 3000));
    expect(kcalOff(inputs({ phase: PHASE, food: three }))).toBeNull();
    // Today is still being eaten: it is no fourth day.
    expect(kcalOff(inputs({ phase: PHASE, food: [...three, food(TODAY, 3000)] }))).toBeNull();
    const late = { ...PHASE, startDate: '2026-11-27' };
    expect(kcalOff(inputs({ phase: late, food: days.map((d) => food(d, 3000)) }))).toBeNull();
  });

  it('needs a phase', () => {
    expect(kcalOff(inputs({ food: days.map((d) => food(d, 4000)) }))).toBeNull();
  });

  // Owner's call, 2026-12-10: a day marked unknown leaves the average, a fast is a day of 0.
  it('reads the marks: an unknown day left out, a fast counted, none before the phase', () => {
    const marks = marksByDate([
      { date: '2026-11-25', kind: 'food', status: 'unknown' },
      { date: '2026-11-29', kind: 'food', status: 'fasted' },
      { date: '2026-11-30', kind: 'food', status: 'fasted' },
      { date: '2026-12-01', kind: 'food', status: 'fasted' },
    ]);
    // 11-26..11-28 at 2,400 and three fasts: 7,200 over six days.
    expect(
      kcalOff(inputs({ phase: PHASE, food: days.map((d) => food(d, 2400)), marks })),
    ).toMatchObject({ averageKcal: 1200, days: 6, unknownDays: 1 });
    // A phase begun after the marked day neither counts it nor calls it unknown.
    const late = { ...PHASE, startDate: '2026-11-26' };
    expect(
      kcalOff(inputs({ phase: late, food: days.map((d) => food(d, 2400)), marks })),
    ).toMatchObject({ days: 6, unknownDays: 0 });
  });
});

describe('protein against the phase', () => {
  const days = ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'];

  it('speaks when most logged days fall short of it', () => {
    const eaten = days.map((d, i) => food(d, 2000, i < 3 ? 100 : 150));
    expect(proteinLow(inputs({ phase: PHASE, food: eaten }))).toEqual({
      id: `protein-low:${MONDAY}`,
      date: TODAY,
      rule: 'protein-low',
      shortDays: 3,
      days: 5,
      targetG: 150,
      unknownDays: 2,
    });
  });

  it('calls a day within a tenth of the target on it, and half the days not most', () => {
    const near = days.map((d) => food(d, 2000, 136));
    expect(proteinLow(inputs({ phase: PHASE, food: near }))).toBeNull();
    const half = days.slice(1).map((d, i) => food(d, 2000, i < 2 ? 90 : 160));
    expect(proteinLow(inputs({ phase: PHASE, food: half }))).toBeNull();
  });
});

describe('weigh-ins during a phase', () => {
  it('speaks after ten days without one', () => {
    expect(weighIn(inputs({ phase: PHASE, lastWeighInOn: '2026-11-20' }))).toEqual({
      id: `weigh-in:${MONDAY}`,
      date: TODAY,
      rule: 'weigh-in',
      days: 12,
    });
    expect(weighIn(inputs({ phase: PHASE, lastWeighInOn: '2026-11-25' }))).toBeNull();
  });

  it('counts from the start of the phase at most', () => {
    const fresh = { ...PHASE, startDate: '2026-11-28' };
    expect(weighIn(inputs({ phase: fresh, lastWeighInOn: '2026-09-01' }))).toBeNull();
    const older = { ...PHASE, startDate: '2026-11-15' };
    expect(weighIn(inputs({ phase: older }))).toMatchObject({ days: 17 });
  });

  it('asks nothing without a phase', () => {
    expect(weighIn(inputs({ lastWeighInOn: '2026-01-01' }))).toBeNull();
  });
});

describe('inboxMessages', () => {
  it('starts a new lifter on the roadmap alone', () => {
    expect(inboxMessages(inputs()).map((m) => m.id)).toEqual(['roadmap']);
  });

  it('adds the knowledge check after a first session, and every rule that speaks', () => {
    const all = inboxMessages(
      inputs({
        program: { ...MWF, exerciseIds: ['bench', 'curl'] },
        lastSessionOn: '2026-11-27',
        sets: sets('bench', MONDAY, 21),
        phase: PHASE,
        food: ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28'].map((d) =>
          food(d, 2600, 90),
        ),
        lastWeighInOn: '2026-11-01',
      }),
    );
    expect(all.map((m) => m.rule)).toEqual([
      'not-training',
      'weigh-in',
      'volume-high',
      'volume-none',
      'kcal-off',
      'protein-low',
      'roadmap',
      'quiz',
    ]);
    // One note per rule per week, at most: the ids carry the week.
    expect(new Set(all.map((m) => m.id)).size).toBe(all.length);
  });
});

// Owner's request, 2026-12-21: a closed month's (in January, the year's) highlights, once.
describe('highlightsNote', () => {
  it('offers the month just closed in its first week, the year in January', () => {
    expect(closedPeriodOn('2026-12-02')).toBe('2026-11');
    expect(closedPeriodOn('2026-12-07')).toBe('2026-11');
    expect(closedPeriodOn('2026-12-08')).toBeNull();
    expect(closedPeriodOn('2027-01-03')).toBe('2026');
  });

  it('speaks once per period, only after a session in it', () => {
    expect(highlightsNote(inputs({ closed: { key: '2026-11', sessions: 3 } }))).toEqual({
      id: 'highlights:2026-11',
      date: TODAY,
      rule: 'highlights',
      period: '2026-11',
    });
    expect(highlightsNote(inputs({ closed: { key: '2026-11', sessions: 0 } }))).toBeNull();
    expect(highlightsNote(inputs())).toBeNull();
    // A count read for another day's period never speaks for today's.
    expect(highlightsNote(inputs({ closed: { key: '2026-10', sessions: 3 } }))).toBeNull();
  });
});
