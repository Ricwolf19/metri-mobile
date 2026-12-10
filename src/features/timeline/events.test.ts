import { describe, expect, it } from 'vitest';

import type { ExerciseRecord } from '@/features/training/records';

import {
  buildTimeline,
  matchesFilter,
  targetKcalOn,
  timelineItems,
  type FoodEvent,
  type SessionEvent,
  type TapeEvent,
  type TimelineSources,
  type WeighInEvent,
} from './events';

/** Local noon of a day: far from any midnight, so `localDateKey` reads the day back. */
const at = (date: string, hour = 12): Date => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hour);
};

const empty = (over: Partial<TimelineSources> = {}): TimelineSources => ({
  from: '2026-10-01',
  today: '2026-11-30',
  sessions: [],
  records: new Map(),
  weighIns: [],
  tape: [],
  tapeBefore: [],
  checkins: [],
  media: [],
  food: [],
  goals: [],
  programs: [],
  injuries: [],
  injuryUpdates: [],
  ...over,
});

const session = (
  id: string,
  end: Date,
  over: Partial<TimelineSources['sessions'][number]> = {},
) => ({
  id,
  startedAt: new Date(end.getTime() - 3600_000),
  completedAt: end,
  durationSeconds: null,
  dayName: 'Push',
  dayOrder: 0,
  setCount: 12,
  volumeKg: 4000,
  ...over,
});

const goal = (over: Partial<TimelineSources['goals'][number]> = {}) => ({
  id: 'g1',
  phase: 'cut' as const,
  startDate: '2026-10-05',
  endedAt: null,
  createdAt: at('2026-10-05', 8),
  targetKcal: 2200,
  adjustments: null,
  rateKgPerWeek: -0.5,
  durationWeeks: 12,
  ...over,
});

const record: ExerciseRecord = { kind: 'weight', weightKg: 100, reps: 5, e1rmKg: null };

describe('buildTimeline', () => {
  it('orders days newest first and, within a day, milestones, work, readings, then the diary', () => {
    const events = buildTimeline(
      empty({
        sessions: [session('s1', at('2026-11-02', 18)), session('s2', at('2026-11-03', 9))],
        weighIns: [{ date: '2026-11-03', weightKg: 80 }],
        food: [{ date: '2026-11-03', meal: 'lunch', kcal: 700, entries: 2 }],
        programs: [
          {
            id: 'up1',
            programId: 'p1',
            name: 'Plan',
            status: 'active',
            startedAt: at('2026-11-03', 7),
            completedAt: null,
          },
        ],
      }),
    );
    expect(events.map((e) => e.key)).toEqual([
      'program:up1:start',
      'session:s2',
      'weighIn:2026-11-03',
      'food:2026-11-03',
      'session:s1',
    ]);
  });

  it('puts two sessions of one day newest first, filed on the day they ended', () => {
    const events = buildTimeline(
      empty({
        sessions: [
          session('morning', at('2026-11-02', 8)),
          session('evening', at('2026-11-02', 19)),
          // Started before midnight, ended after it: the day of the END.
          session('late', at('2026-11-03', 0), { startedAt: at('2026-11-02', 23) }),
        ],
      }),
    );
    expect(events.map((e) => [e.key, e.date])).toEqual([
      ['session:late', '2026-11-03'],
      ['session:evening', '2026-11-02'],
      ['session:morning', '2026-11-02'],
    ]);
  });

  it('attaches the records a session set, and only to it', () => {
    const events = buildTimeline(
      empty({
        sessions: [session('s1', at('2026-11-02')), session('s2', at('2026-11-04'))],
        records: new Map([['s2', [{ exerciseId: 'bench', name: 'Bench press', record }]]]),
      }),
    ) as SessionEvent[];
    const byId = new Map(events.map((e) => [e.logId, e]));
    expect(byId.get('s2')?.records).toEqual([{ exerciseId: 'bench', name: 'Bench press', record }]);
    expect(byId.get('s1')?.records).toEqual([]);
  });

  it('reads a session’s length from its record, else from its own start and end', () => {
    const [saved, derived] = buildTimeline(
      empty({
        sessions: [
          session('saved', at('2026-11-04'), { durationSeconds: 2700 }),
          session('derived', at('2026-11-03')),
        ],
      }),
    ) as SessionEvent[];
    expect(saved.durationSeconds).toBe(2700);
    expect(derived.durationSeconds).toBe(3600);
  });

  it('keeps nothing before the window or after today', () => {
    const events = buildTimeline(
      empty({
        sessions: [session('old', at('2026-09-30'))],
        weighIns: [{ date: '2026-09-29', weightKg: 81 }],
        // A meal copied ahead is planned, not eaten.
        food: [{ date: '2026-12-01', meal: 'lunch', kcal: 700, entries: 1 }],
      }),
    );
    expect(events).toEqual([]);
  });
});

describe('weigh-ins', () => {
  const days = (first: string, values: number[]) =>
    values.map((weightKg, i) => {
      const d = at(first);
      d.setDate(d.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { date: key, weightKg };
    });

  it('shows the reading with the 7-day average ending that day', () => {
    const [latest] = buildTimeline(
      empty({ weighIns: days('2026-11-01', [80, 81, 82]) }),
    ) as WeighInEvent[];
    expect(latest).toMatchObject({ date: '2026-11-03', weightKg: 82, avgKg: 81, avgCount: 3 });
  });

  it('judges the week against the one before only when both hold three weigh-ins', () => {
    // A fortnight before the window counts for the window's first averages.
    const readings = days('2026-09-24', [82, 82, 82, 82, 82, 82, 82, 81, 81, 81, 81, 81, 81, 81]);
    const events = buildTimeline(empty({ weighIns: readings })) as WeighInEvent[];
    const last = events[0];
    expect(last.date).toBe('2026-10-07');
    expect(last.avgKg).toBe(81);
    expect(last.weekChangeKg).toBe(-1);
    // Out of the window: read for the average, never an event of its own.
    expect(events.every((e) => e.date >= '2026-10-01')).toBe(true);

    const thin = buildTimeline(
      empty({ weighIns: [...days('2026-09-24', [82, 82]), ...days('2026-10-01', [81, 81, 81])] }),
    ) as WeighInEvent[];
    expect(thin[0].weekChangeKg).toBeNull();
  });

  it('skips a day that holds only a body-fat reading', () => {
    expect(buildTimeline(empty({ weighIns: [{ date: '2026-11-01', weightKg: null }] }))).toEqual(
      [],
    );
  });
});

describe('tape', () => {
  it('gives each site its change against its previous reading, the one before the window too', () => {
    const events = buildTimeline(
      empty({
        tapeBefore: [{ site: 'waist', valueCm: 85 }],
        tape: [
          { date: '2026-11-08', site: 'waist', valueCm: 83.4 },
          { date: '2026-11-01', site: 'hips', valueCm: 100 },
          { date: '2026-11-01', site: 'waist', valueCm: 84 },
          { date: '2026-11-08', site: 'hips', valueCm: 99.5 },
          // A site a newer build knows and this one does not: kept, never drawn.
          { date: '2026-11-08', site: 'ankle', valueCm: 22 },
        ],
      }),
    ) as TapeEvent[];
    expect(events.map((e) => e.date)).toEqual(['2026-11-08', '2026-11-01']);
    expect(events[0].sites).toEqual([
      { site: 'waist', valueCm: 83.4, deltaCm: -0.6 },
      { site: 'hips', valueCm: 99.5, deltaCm: -0.5 },
    ]);
    expect(events[1].sites).toEqual([
      { site: 'waist', valueCm: 84, deltaCm: -1 },
      { site: 'hips', valueCm: 100, deltaCm: null },
    ]);
  });
});

describe('food days', () => {
  it('sums a day by meal, never lists every food, and reads it against the phase', () => {
    const [day] = buildTimeline(
      empty({
        goals: [goal()],
        food: [
          { date: '2026-11-02', meal: 'dinner', kcal: 900, entries: 3 },
          { date: '2026-11-02', meal: 'breakfast', kcal: 500, entries: 2 },
          // Stored text this build does not know: the catch-all.
          { date: '2026-11-02', meal: 'brunch', kcal: 100, entries: 1 },
        ],
      }),
    ) as FoodEvent[];
    expect(day).toMatchObject({ kcal: 1500, entries: 6, targetKcal: 2200 });
    expect(day.meals).toEqual([
      { meal: 'breakfast', kcal: 500 },
      { meal: 'dinner', kcal: 900 },
      { meal: 'other', kcal: 100 },
    ]);
  });

  it('takes back the adjustments made after a day, and has no target outside a phase', () => {
    const goals = [
      goal({
        targetKcal: 2000,
        adjustments: [
          { date: '2026-10-20', kcalDelta: -100 },
          { date: '2026-11-03', kcalDelta: -100 },
        ],
      }),
    ];
    expect(targetKcalOn(goals, '2026-10-10')).toBe(2200);
    expect(targetKcalOn(goals, '2026-10-20')).toBe(2100);
    expect(targetKcalOn(goals, '2026-11-05')).toBe(2000);
    expect(targetKcalOn(goals, '2026-10-01')).toBeNull();
    expect(targetKcalOn([goal({ endedAt: at('2026-10-10') })], '2026-10-11')).toBeNull();
  });

  // Owner's call, 2026-12-10: an unknown day is never judged, and a fast is a day recorded.
  it('never reads a day marked unknown against the phase, and shows a fast as a day of 0', () => {
    const days = buildTimeline(
      empty({
        goals: [goal()],
        food: [
          { date: '2026-11-02', meal: 'lunch', kcal: 700, entries: 2 },
          { date: '2026-11-04', meal: 'lunch', kcal: 600, entries: 1 },
        ],
        marks: [
          { date: '2026-11-02', kind: 'food', status: 'unknown' },
          { date: '2026-11-03', kind: 'food', status: 'fasted' },
          // A fast beside food is no fast; water marks are not food days.
          { date: '2026-11-04', kind: 'food', status: 'fasted' },
          { date: '2026-11-05', kind: 'water', status: 'unknown' },
        ],
      }),
    ).filter((e): e is FoodEvent => e.kind === 'food');
    expect(days.map((d) => [d.date, d.mark, d.targetKcal, d.kcal])).toEqual([
      ['2026-11-04', null, 2200, 600],
      ['2026-11-03', 'fasted', 2200, 0],
      ['2026-11-02', 'unknown', null, 700],
    ]);
  });
});

describe('milestones', () => {
  it('marks a phase’s start and end, a new phase above the one it ended', () => {
    const events = buildTimeline(
      empty({
        goals: [
          goal({ id: 'cut', endedAt: at('2026-11-02', 9) }),
          goal({
            id: 'bulk',
            phase: 'bulk',
            startDate: '2026-11-02',
            createdAt: at('2026-11-02', 9),
          }),
        ],
      }),
    );
    expect(events.map((e) => e.key)).toEqual([
      'phase:bulk:start',
      'phase:cut:end',
      'phase:cut:start',
    ]);
    // 28 days after its start: the first day of its fifth week (week 1 is its first seven days).
    expect(events[1]).toMatchObject({ endedWeek: 5, active: false });
    expect(events[0]).toMatchObject({ active: true });
  });

  it('marks a program’s enrolment and its finish, never an abandonment', () => {
    const events = buildTimeline(
      empty({
        programs: [
          {
            id: 'a',
            programId: 'p',
            name: 'Plan',
            status: 'completed',
            startedAt: at('2026-10-02'),
            completedAt: at('2026-11-20'),
          },
          {
            id: 'b',
            programId: 'q',
            name: null,
            status: 'abandoned',
            startedAt: at('2026-11-21'),
            completedAt: null,
          },
        ],
      }),
    );
    expect(events.map((e) => e.key)).toEqual([
      'program:b:start',
      'program:a:finish',
      'program:a:start',
    ]);
  });
});

describe('check-ins', () => {
  it('counts photos and clips and keeps the first few, poses in order, then clips', () => {
    const media = (id: string, kind: 'photo' | 'video', pose: string | null, minute: number) => ({
      id,
      checkinId: 'c1',
      kind,
      pose: pose as never,
      thumbUri: `${id}.jpg`,
      durationMs: kind === 'video' ? 4000 : null,
      takenAt: new Date(2026, 10, 2, 9, minute),
    });
    const [event] = buildTimeline(
      empty({
        checkins: [{ id: 'c1', date: '2026-11-02', createdAt: at('2026-11-02', 9) }],
        media: [
          media('clip', 'video', null, 0),
          media('flex', 'photo', 'flex', 1),
          media('front', 'photo', 'front', 2),
          media('back', 'photo', 'back', 3),
          media('left', 'photo', 'left', 4),
          { ...media('other', 'photo', 'front', 5), checkinId: 'c2' },
        ],
      }),
    );
    expect(event).toMatchObject({ kind: 'checkin', photos: 4, clips: 1 });
    expect(event.kind === 'checkin' && event.thumbs.map((m) => m.id)).toEqual([
      'front',
      'back',
      'left',
      'flex',
    ]);
  });
});

describe('filters and grouping', () => {
  const events = buildTimeline(
    empty({
      sessions: [session('s1', at('2026-10-30')), session('s2', at('2026-11-02'))],
      records: new Map([['s2', [{ exerciseId: 'bench', name: 'Bench', record }]]]),
      weighIns: [{ date: '2026-11-02', weightKg: 80 }],
      food: [{ date: '2026-10-30', meal: 'lunch', kcal: 600, entries: 1 }],
      goals: [goal()],
    }),
  );

  it('narrows to a module, records to the sessions that set one, a phase to body and diary', () => {
    const keys = (filter: Parameters<typeof matchesFilter>[1]) =>
      events.filter((e) => matchesFilter(e, filter)).map((e) => e.key);
    expect(keys('records')).toEqual(['session:s2']);
    expect(keys('training')).toEqual(['session:s2', 'session:s1']);
    expect(keys('body')).toEqual(['weighIn:2026-11-02', 'phase:g1:start']);
    expect(keys('nutrition')).toEqual(['food:2026-10-30', 'phase:g1:start']);
    expect(keys('photos')).toEqual([]);
    expect(keys('all')).toHaveLength(events.length);
  });

  it('heads each month and each day, and marks the last event of a day', () => {
    expect(
      timelineItems(events, 'all').map((i) =>
        i.type === 'event' ? `${i.key}${i.lastOfDay ? ' (last)' : ''}` : i.key,
      ),
    ).toEqual([
      'month:2026-11',
      'day:2026-11-02',
      'session:s2',
      'weighIn:2026-11-02 (last)',
      'month:2026-10',
      'day:2026-10-30',
      'session:s1',
      'food:2026-10-30 (last)',
      'day:2026-10-05',
      'phase:g1:start (last)',
    ]);
    expect(timelineItems(events, 'photos')).toEqual([]);
  });
});

describe('injuries & pain (owner’s call, 2026-12-10)', () => {
  const problem = (over: Partial<TimelineSources['injuries'][number]> = {}) => ({
    id: 'p1',
    region: 'knee' as const,
    side: 'left' as const,
    startedOn: '2026-11-01',
    pain: 6,
    resolvedOn: null,
    resolution: null,
    createdAt: at('2026-11-01'),
    updatedAt: at('2026-11-01'),
    ...over,
  });

  it('dates a problem on the day it started, each update on its day, and the resolution', () => {
    const events = buildTimeline(
      empty({
        injuries: [
          problem({
            resolvedOn: '2026-11-20',
            resolution: 'Physio, three weeks of exercises',
            updatedAt: at('2026-11-20', 18),
          }),
        ],
        injuryUpdates: [
          {
            id: 'u1',
            injuryId: 'p1',
            region: 'knee',
            side: 'left',
            date: '2026-11-08',
            trend: 'better',
            pain: 3,
            createdAt: at('2026-11-08'),
          },
        ],
      }),
    );
    expect(events.map((e) => [e.key, e.date])).toEqual([
      ['injury:p1:resolved', '2026-11-20'],
      ['injury-update:u1', '2026-11-08'],
      ['injury:p1:start', '2026-11-01'],
    ]);
    expect(events[2]).toMatchObject({ edge: 'start', pain: 6, region: 'knee', side: 'left' });
    expect(events[1]).toMatchObject({ edge: 'update', trend: 'better', pain: 3 });
    expect(events[0]).toMatchObject({
      edge: 'resolved',
      pain: null,
      resolution: 'Physio, three weeks of exercises',
    });
  });

  it('keeps a start from before the window out, its resolution in', () => {
    const events = buildTimeline(
      empty({ injuries: [problem({ startedOn: '2026-09-10', resolvedOn: '2026-10-03' })] }),
    );
    expect(events.map((e) => e.key)).toEqual(['injury:p1:resolved']);
  });

  it('sits after the session it bears on and before the readings, under Training and Body', () => {
    const events = buildTimeline(
      empty({
        sessions: [session('s1', at('2026-11-01', 10))],
        weighIns: [{ date: '2026-11-01', weightKg: 80 }],
        injuries: [problem()],
      }),
    );
    expect(events.map((e) => e.key)).toEqual([
      'session:s1',
      'injury:p1:start',
      'weighIn:2026-11-01',
    ]);
    const injury = events[1];
    expect(matchesFilter(injury, 'training')).toBe(true);
    expect(matchesFilter(injury, 'body')).toBe(true);
    expect(matchesFilter(injury, 'nutrition')).toBe(false);
    expect(matchesFilter(injury, 'records')).toBe(false);
  });
});
