import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  bodyMeasurements,
  dayMarks,
  exercises,
  foodLogs,
  setLogs,
  users,
  workoutDays,
  workoutLogs,
  type LoadDetail,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { sessionSummary } = await import('@/features/training/session.repo');
const {
  firstRecordedDay,
  foodDaysQuery,
  sessionRecordsFor,
  tapeBeforeQuery,
  timelineSessionsQuery,
} = await import('./timeline.repo');

const U = 'u-1';
const OTHER = 'u-2';

const wipe = () => {
  for (const table of [
    setLogs,
    workoutLogs,
    workoutDays,
    exercises,
    users,
    bodyMeasurements,
    foodLogs,
    dayMarks,
  ])
    db.delete(table).run();
  db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
  db.insert(exercises)
    .values([
      { id: 'bench', name: 'Bench', category: 'chest', equipment: 'barbell' },
      { id: 'row', name: 'Row', category: 'back', equipment: 'dumbbell' },
    ])
    .run();
  db.insert(workoutDays).values({ id: 'push', routineId: 'r', name: 'Push', orderIndex: 0 }).run();
};

let seq = 0;

type SetSpec = {
  exerciseId?: string;
  weightKg: number;
  reps: number;
  isWarmup?: boolean;
  load?: LoadDetail;
};

const logSession = (
  completedAt: Date,
  sets: SetSpec[],
  opts: { userId?: string; status?: 'completed' | 'in_progress' } = {},
) => {
  const id = `log-${seq++}`;
  db.insert(workoutLogs)
    .values({
      id,
      userId: opts.userId ?? U,
      userProgramId: 'up',
      workoutDayId: 'push',
      weekNumber: 1,
      status: opts.status ?? 'completed',
      startedAt: new Date(completedAt.getTime() - 3600_000),
      completedAt,
    })
    .run();
  sets.forEach((s, i) => {
    db.insert(setLogs)
      .values({
        id: `${id}-set-${i}`,
        workoutLogId: id,
        exerciseId: s.exerciseId ?? 'bench',
        setNumber: i + 1,
        weightKg: s.weightKg,
        reps: s.reps,
        rir: 1,
        isWarmup: s.isWarmup ?? false,
        load: s.load ?? null,
        createdAt: new Date(completedAt.getTime() - 3600_000 + i * 60_000),
      })
      .run();
  });
  return id;
};

const day = (n: number) => new Date(2026, 9, n, 18);

describe('timelineSessionsQuery', () => {
  beforeEach(wipe);

  it('reads the owner’s completed sessions in the window, with the split and working-set totals', () => {
    logSession(day(1), [{ weightKg: 100, reps: 5 }]);
    const id = logSession(day(10), [
      { weightKg: 60, reps: 10, isWarmup: true },
      { weightKg: 100, reps: 5 },
      // Two dumbbells: the typed number is one of them.
      {
        exerciseId: 'row',
        weightKg: 30,
        reps: 10,
        load: { kind: 'dumbbell', perHandKg: 30, hands: 2 },
      },
    ]);
    logSession(day(11), [{ weightKg: 100, reps: 5 }], { status: 'in_progress' });
    logSession(day(12), [{ weightKg: 100, reps: 5 }], { userId: OTHER });

    const rows = timelineSessionsQuery(U, new Date(2026, 9, 5)).all();
    expect(rows).toEqual([
      expect.objectContaining({ id, dayName: 'Push', dayOrder: 0, setCount: 2, volumeKg: 1100 }),
    ]);
  });
});

describe('sessionRecordsFor', () => {
  beforeEach(wipe);

  it('finds the records the session summary finds, read against the whole history', () => {
    const ids = [
      logSession(day(1), [{ weightKg: 100, reps: 5 }]),
      logSession(day(3), [{ weightKg: 100, reps: 5 }]),
      // Out of any window shown below, but part of the history a record is read against.
      logSession(day(5), [{ weightKg: 105, reps: 5 }]),
      logSession(day(8), [{ weightKg: 102.5, reps: 5 }]),
      logSession(day(10), [
        { weightKg: 107.5, reps: 3 },
        { exerciseId: 'row', weightKg: 30, reps: 10 },
      ]),
    ];
    // Another account's heavier set on the same device is nobody's baseline here.
    logSession(day(9), [{ weightKg: 200, reps: 5 }], { userId: OTHER });

    const records = sessionRecordsFor(U, ids, 'en');
    for (const id of ids) {
      const expected = sessionSummary(id, 'en')
        .exercises.filter((e) => e.record)
        .map((e) => ({ exerciseId: e.exerciseId, name: e.name, record: e.record }));
      expect(records.get(id) ?? []).toEqual(expected);
    }
    // The heaviest yet, and the strongest set by estimate: the best estimated max.
    expect(records.get(ids[2])?.map((r) => r.record.kind)).toEqual(['e1rm']);
    expect(records.get(ids[4])?.map((r) => r.exerciseId)).toEqual(['bench']);
    // The first two sessions are the baseline; a lighter one sets nothing.
    expect(records.has(ids[0])).toBe(false);
    expect(records.has(ids[3])).toBe(false);

    // Only the sessions asked about come back, still read against everything before them.
    expect([...sessionRecordsFor(U, [ids[4]], 'en').keys()]).toEqual([ids[4]]);
    expect(sessionRecordsFor(U, [], 'en').size).toBe(0);
  });
});

describe('tapeBeforeQuery', () => {
  beforeEach(wipe);

  it('reads each site’s newest reading before the window', () => {
    const tape = (date: string, site: string, valueCm: number, userId = U) =>
      db
        .insert(bodyMeasurements)
        .values({ id: `${userId}-${date}-${site}`, userId, date, site, valueCm })
        .run();
    tape('2026-09-01', 'waist', 86);
    tape('2026-09-20', 'waist', 85);
    tape('2026-10-02', 'waist', 84);
    tape('2026-09-10', 'hips', 101);
    tape('2026-09-25', 'hips', 99, OTHER);

    const rows = tapeBeforeQuery(U, '2026-10-01').all();
    expect(
      rows
        .map(({ site, valueCm }) => ({ site, valueCm }))
        .sort((a, b) => a.site.localeCompare(b.site)),
    ).toEqual([
      { site: 'hips', valueCm: 101 },
      { site: 'waist', valueCm: 85 },
    ]);
  });
});

describe('foodDaysQuery', () => {
  beforeEach(wipe);

  it('sums the diary per day and meal from the window on', () => {
    const food = (date: string, meal: 'lunch' | 'dinner', kcal: number) =>
      db
        .insert(foodLogs)
        .values({ id: crypto.randomUUID(), userId: U, date, meal, name: 'x', kcal })
        .run();
    food('2026-09-30', 'lunch', 999);
    food('2026-10-02', 'lunch', 400);
    food('2026-10-02', 'lunch', 300);
    food('2026-10-02', 'dinner', 800);

    const rows = foodDaysQuery(U, '2026-10-01').all();
    expect(rows.sort((a, b) => a.meal.localeCompare(b.meal))).toEqual([
      { date: '2026-10-02', meal: 'dinner', kcal: 800, entries: 1 },
      { date: '2026-10-02', meal: 'lunch', kcal: 700, entries: 2 },
    ]);
  });
});

describe('firstRecordedDay', () => {
  beforeEach(wipe);

  it('is the earliest day anything was recorded, or null with nothing at all', () => {
    expect(firstRecordedDay(U)).toBeNull();
    logSession(day(10), [{ weightKg: 100, reps: 5 }]);
    db.insert(foodLogs)
      .values({ id: 'f', userId: U, date: '2026-10-04', meal: 'lunch', name: 'x', kcal: 1 })
      .run();
    // Another account's older row does not move the start of this one's history.
    logSession(day(1), [{ weightKg: 100, reps: 5 }], { userId: OTHER });
    expect(firstRecordedDay(U)).toBe('2026-10-04');
  });

  // A fasted day is a food day of 0 on the rail: "Load earlier" must reach it. An unknown mark
  // draws nothing alone, and a water mark is no food day.
  it('reaches back to a day marked fasted, and only to one', () => {
    db.insert(foodLogs)
      .values({ id: 'f', userId: U, date: '2026-10-04', meal: 'lunch', name: 'x', kcal: 1 })
      .run();
    const mark = (id: string, date: string, kind: 'food' | 'water', status: 'unknown' | 'fasted') =>
      db.insert(dayMarks).values({ id, userId: U, date, kind, status }).run();
    mark('u', '2026-09-01', 'food', 'unknown');
    mark('w', '2026-09-02', 'water', 'unknown');
    expect(firstRecordedDay(U)).toBe('2026-10-04');
    mark('fast', '2026-09-20', 'food', 'fasted');
    expect(firstRecordedDay(U)).toBe('2026-09-20');
  });
});
