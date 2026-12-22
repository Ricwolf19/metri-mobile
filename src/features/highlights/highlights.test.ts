import { describe, expect, it } from 'vitest';

import { rateSessions, type RatedSession } from '@/features/training/strength';

import {
  buildHighlights,
  defaultPeriod,
  isClosed,
  liftChanges,
  parsePeriod,
  periodRange,
  periodsBetween,
  type HighlightSources,
  type Period,
} from './highlights';

const NOV: Period = { kind: 'month', key: '2026-11' };
const YEAR: Period = { kind: 'year', key: '2026' };
const TODAY = '2026-12-21';

const at = (date: string, hour = 18) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hour);
};

const base = (over: Partial<HighlightSources> = {}): HighlightSources => ({
  period: NOV,
  today: TODAY,
  sessions: [],
  records: new Map(),
  byExercise: new Map(),
  loadless: () => false,
  rules: {},
  trainingDays: [],
  weighIns: [],
  tape: [],
  goals: [],
  checkins: [],
  media: [],
  food: [],
  marks: [],
  ...over,
});

const session = (id: string, date: string, setCount = 10, volumeKg = 5000) => ({
  id,
  completedAt: at(date),
  durationSeconds: 3600,
  dayName: 'Upper A',
  setCount,
  volumeKg,
});

type Spec = [number, number, number?];
const rated = (date: string, ...sets: Spec[]): RatedSession =>
  rateSessions([
    {
      logId: `l-${date}`,
      startedAt: at(date, 17),
      completedAt: at(date),
      sets: sets.map(([weightKg, reps, rir]) => ({
        weightKg,
        reps,
        rir: rir ?? null,
        isFailure: false,
        createdAt: at(date, 17),
      })),
    },
  ])[0];

const goal = (phase: 'cut' | 'bulk' | 'maintain', startDate: string, rate = -0.5) => ({
  phase,
  startDate,
  endedAt: null,
  targetKcal: 2000,
  proteinG: 150,
  adjustments: [],
  rateKgPerWeek: rate,
});

describe('periods', () => {
  it('parses a month or a year, and nothing else', () => {
    expect(parsePeriod('2026-11')).toEqual(NOV);
    expect(parsePeriod('2026')).toEqual(YEAR);
    expect(parsePeriod('2026-13')).toBeNull();
    expect(parsePeriod(['2026'])).toBeNull();
  });

  it('runs from the first day to the first day after, across a year end', () => {
    expect(periodRange(NOV)).toEqual({ from: '2026-11-01', to: '2026-12-01' });
    expect(periodRange({ kind: 'month', key: '2026-12' })).toEqual({
      from: '2026-12-01',
      to: '2027-01-01',
    });
    expect(periodRange(YEAR)).toEqual({ from: '2026-01-01', to: '2027-01-01' });
    expect(isClosed(NOV, TODAY)).toBe(true);
    expect(isClosed(YEAR, TODAY)).toBe(false);
  });

  it('lists the periods from the first record, newest first', () => {
    expect(periodsBetween('2026-10-15', TODAY, 'month').map((p) => p.key)).toEqual([
      '2026-12',
      '2026-11',
      '2026-10',
    ]);
    expect(periodsBetween('2025-03-01', TODAY, 'year').map((p) => p.key)).toEqual(['2026', '2025']);
    expect(periodsBetween(null, TODAY, 'month')).toEqual([]);
  });

  it('opens on the month just closed, or this month for a first-month lifter', () => {
    expect(defaultPeriod('2026-10-01', TODAY)).toEqual(NOV);
    expect(defaultPeriod('2026-12-05', TODAY)).toEqual({ kind: 'month', key: '2026-12' });
    expect(defaultPeriod('2025-12-01', '2026-01-04')).toEqual({ kind: 'month', key: '2025-12' });
  });
});

describe('the training blocks', () => {
  it('sums the period by the day each session ended, and hides with none', () => {
    const h = buildHighlights(
      base({
        sessions: [
          session('a', '2026-11-03'),
          session('b', '2026-11-03', 6, 2000),
          session('c', '2026-12-02'),
        ],
      }),
    );
    expect(h.training).toEqual({ sessions: 2, sets: 16, volumeKg: 7000, seconds: 7200, days: 1 });
    expect(h.bestSession).toMatchObject({ logId: 'a', date: '2026-11-03' });
    expect(buildHighlights(base()).training).toBeNull();
    expect(buildHighlights(base()).empty).toBe(true);
  });

  it("names a year's best month by sessions, then volume", () => {
    const h = buildHighlights(
      base({
        period: YEAR,
        sessions: [
          session('a', '2026-03-02'),
          session('b', '2026-03-09'),
          session('c', '2026-05-04', 10, 9000),
          session('d', '2026-05-11'),
          session('e', '2026-06-01'),
        ],
      }),
    );
    expect(h.bestMonth).toEqual({ month: '2026-05', sessions: 2, volumeKg: 14000 });
    // A month never has a best month.
    expect(buildHighlights(base({ sessions: [session('a', '2026-11-02')] })).bestMonth).toBeNull();
  });

  it('counts weeks trained, the longest run of them and adherence once enough was marked', () => {
    const h = buildHighlights(
      base({
        sessions: ['2026-11-02', '2026-11-10', '2026-11-17', '2026-11-30'].map((d, i) =>
          session(`s${i}`, d),
        ),
        trainingDays: [
          { date: '2026-11-02', status: 'trained' },
          { date: '2026-11-10', status: 'trained' },
          { date: '2026-11-17', status: 'trained' },
          { date: '2026-11-24', status: 'skipped' },
          { date: '2026-11-25', status: 'rest' },
        ],
      }),
    );
    expect(h.consistency).toEqual({
      weeksTrained: 4,
      longestWeekRun: 3,
      adherence: { trained: 3, missed: 1, share: 0.75 },
    });
  });

  it('lists the records the strongest kind first', () => {
    const rec = (kind: 'e1rm' | 'weight' | 'reps') => ({
      exerciseId: kind,
      name: kind,
      record: { kind, weightKg: 100, reps: 5, e1rmKg: null },
    });
    const h = buildHighlights(
      base({
        sessions: [session('a', '2026-11-03'), session('b', '2026-11-20')],
        records: new Map([
          ['a', [rec('reps'), rec('e1rm')]],
          ['b', [rec('weight')]],
        ]),
      }),
    );
    expect(h.records?.count).toBe(3);
    expect(h.records?.top.map((r) => r.record.kind)).toEqual(['e1rm', 'weight', 'reps']);
  });

  it('reads gains and drops at comparable sets, a drop only past 5 %', () => {
    const up = [
      rated('2026-11-02', [100, 5, 2]),
      rated('2026-11-09', [102.5, 5, 2]),
      rated('2026-11-16', [105, 5, 2]),
      rated('2026-11-23', [110, 5, 2]),
    ];
    const down = [
      rated('2026-11-02', [100, 5, 2]),
      rated('2026-11-09', [100, 5, 2]),
      rated('2026-11-16', [90, 5, 2]),
      rated('2026-11-23', [90, 5, 2]),
    ];
    const slight = down.map((s, i) =>
      i < 2 ? s : rated(`2026-11-${16 + (i - 2) * 7}`, [98, 5, 2]),
    );
    const changes = liftChanges(
      new Map([
        ['up', up],
        ['down', down],
        ['slight', slight],
      ]),
      () => false,
    );
    expect(changes.find((c) => c.exerciseId === 'up')?.change).toBeCloseTo(110 / 102.5 - 1, 6);
    const h = buildHighlights(
      base({
        byExercise: new Map([
          ['up', up],
          ['down', down],
          ['slight', slight],
        ]),
      }),
    );
    expect(h.gains.map((g) => g.exerciseId)).toEqual(['up']);
    expect(h.drops.map((g) => g.exerciseId)).toEqual(['down']);
  });

  it('needs four sessions before a lift reads a change', () => {
    const three = [
      rated('2026-11-02', [100, 5, 2]),
      rated('2026-11-09', [105, 5, 2]),
      rated('2026-11-16', [110, 5, 2]),
    ];
    expect(liftChanges(new Map([['x', three]]), () => false)).toEqual([]);
  });

  it("keeps the period's effort findings, and none the plan asks for", () => {
    const fail = (d: string) =>
      rateSessions([
        {
          logId: d,
          startedAt: at(d),
          completedAt: at(d),
          sets: [{ weightKg: 50, reps: 10, rir: null, isFailure: true, createdAt: at(d) }],
        },
      ])[0];
    const history = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'].map(
      fail,
    );
    expect(
      buildHighlights(base({ byExercise: new Map([['curl', history]]) })).anomalies,
    ).toMatchObject([{ kind: 'alwaysFailure' }]);
    expect(
      buildHighlights(
        base({ byExercise: new Map([['curl', history]]), rules: { failureByDesign: () => true } }),
      ).anomalies,
    ).toEqual([]);
  });
});

describe('the body blocks', () => {
  const weighIns = (start: number, end: number) => [
    { date: '2026-11-01', weightKg: start },
    { date: '2026-11-02', weightKg: start },
    { date: '2026-11-03', weightKg: start },
    { date: '2026-11-26', weightKg: end },
    { date: '2026-11-28', weightKg: end },
    { date: '2026-11-30', weightKg: end },
  ];

  it('reads weight as weekly averages, judged by the phase', () => {
    const cut = buildHighlights(
      base({ weighIns: weighIns(80, 78.5), goals: [goal('cut', '2026-10-01', -0.4)] }),
    );
    expect(cut.weight).toMatchObject({
      startKg: 80,
      endKg: 78.5,
      phase: 'cut',
      verdict: 'onTrack',
    });
    expect(cut.weight?.changeKg).toBeCloseTo(-1.5, 6);
    expect(cut.weight?.plannedKg).toBeCloseTo(-0.4 * (29 / 7), 6);
    const bulk = buildHighlights(
      base({ weighIns: weighIns(80, 78.5), goals: [goal('bulk', '2026-10-01', 0.25)] }),
    );
    expect(bulk.weight?.verdict).toBe('otherWay');
    const hold = buildHighlights(
      base({ weighIns: weighIns(80, 80.5), goals: [goal('maintain', '2026-10-01', 0)] }),
    );
    expect(hold.weight?.verdict).toBe('onTrack');
    const flat = buildHighlights(
      base({ weighIns: weighIns(80, 79.9), goals: [goal('cut', '2026-10-01')] }),
    );
    expect(flat.weight?.verdict).toBe('flat');
    // No phase: shown, never judged.
    expect(buildHighlights(base({ weighIns: weighIns(80, 79) })).weight).toMatchObject({
      verdict: null,
      plannedKg: null,
    });
  });

  it('never judges a thin week', () => {
    const thin = weighIns(80, 78).filter((w) => w.date !== '2026-11-02');
    expect(buildHighlights(base({ weighIns: thin })).weight).toBeNull();
  });

  it("picks the tape's most improved site and the one that went the wrong way", () => {
    const tape = [
      { date: '2026-11-02', site: 'waist', valueCm: 90 },
      { date: '2026-11-30', site: 'waist', valueCm: 87 },
      { date: '2026-11-02', site: 'arm_left', valueCm: 38 },
      { date: '2026-11-30', site: 'arm_left', valueCm: 37 },
      { date: '2026-11-02', site: 'chest', valueCm: 100 },
      { date: '2026-11-30', site: 'chest', valueCm: 100.2 },
      { date: '2026-11-02', site: 'mystery', valueCm: 1 },
      { date: '2026-11-30', site: 'mystery', valueCm: 9 },
    ];
    const maintain = buildHighlights(base({ tape, goals: [goal('maintain', '2026-10-01', 0)] }));
    expect(maintain.tape?.best).toMatchObject({ site: 'waist', changeCm: -3 });
    expect(maintain.tape?.wrongWay).toMatchObject({ site: 'arm_left', changeCm: -1 });
    expect(maintain.tape?.sites).toBe(3);
    // On a cut a smaller arm is expected, not the wrong way.
    expect(
      buildHighlights(base({ tape, goals: [goal('cut', '2026-10-01')] })).tape?.wrongWay,
    ).toBeNull();
  });

  it('pairs the first and last check-in with a photo, the front pose first', () => {
    const photo = (id: string, checkinId: string, pose: 'front' | 'back') => ({
      id,
      checkinId,
      kind: 'photo' as const,
      pose,
      thumbUri: `${id}.jpg`,
      durationMs: null,
      takenAt: at('2026-11-02'),
    });
    const h = buildHighlights(
      base({
        checkins: [
          { id: 'c1', date: '2026-11-02' },
          { id: 'c2', date: '2026-11-16' },
          { id: 'c3', date: '2026-11-30' },
          { id: 'c4', date: '2026-11-29' },
        ],
        media: [photo('p1', 'c1', 'back'), photo('p2', 'c1', 'front'), photo('p3', 'c3', 'back')],
      }),
    );
    expect(h.photos).toMatchObject({
      first: { checkinId: 'c1', media: { id: 'p2' } },
      last: { checkinId: 'c3', media: { id: 'p3' } },
      checkins: 2,
    });
    expect(
      buildHighlights(
        base({ checkins: [{ id: 'c1', date: '2026-11-02' }], media: [photo('p', 'c1', 'front')] }),
      ).photos,
    ).toBeNull();
  });
});

describe('the nutrition block', () => {
  it('averages the counted days only: a fast is 0, unknown and empty days are counted apart', () => {
    const h = buildHighlights(
      base({
        food: [
          { date: '2026-11-01', kcal: 2000, proteinG: 140, entries: 3 },
          { date: '2026-11-02', kcal: 2400, proteinG: 160, entries: 4 },
          { date: '2026-11-03', kcal: 5000, proteinG: 50, entries: 2 },
        ],
        marks: [
          { date: '2026-11-03', kind: 'food', status: 'unknown' },
          { date: '2026-11-04', kind: 'food', status: 'fasted' },
        ],
        goals: [goal('cut', '2026-11-02')],
      }),
    );
    expect(h.nutrition).toMatchObject({ daysLogged: 3, daysUnknown: 27 });
    expect(h.nutrition?.avgKcal).toBeCloseTo((2000 + 2400 + 0) / 3, 6);
    expect(h.nutrition?.avgProteinG).toBeCloseTo(100, 6);
    // Only the days a phase ran have a target.
    expect(h.nutrition?.targetKcal).toBe(2000);
    expect(buildHighlights(base()).nutrition).toBeNull();
  });

  it('stops at today in a month under way', () => {
    const h = buildHighlights(
      base({
        period: { kind: 'month', key: '2026-12' },
        food: [{ date: '2026-12-21', kcal: 1000, proteinG: 80, entries: 1 }],
      }),
    );
    // Twenty days gone by with nothing; today is open, not unknown.
    expect(h.nutrition).toMatchObject({ daysLogged: 1, daysUnknown: 20 });
  });
});
