import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  bodyMetrics,
  dayMarks,
  exercises,
  foodLogs,
  progressCheckins,
  progressPhotos,
  setLogs,
  trainingDays,
  users,
  workoutDays,
  workoutLogs,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { highlightSources } = await import('./highlights.repo');
const { buildHighlights } = await import('./highlights');

const U = 'u-1';
const OTHER = 'u-2';
const NOV = { kind: 'month', key: '2026-11' } as const;
const opts = { today: '2026-12-21', locale: 'en' as const, failureByDesign: false };

const wipe = () => {
  for (const table of [
    setLogs,
    workoutLogs,
    workoutDays,
    exercises,
    users,
    bodyMetrics,
    foodLogs,
    dayMarks,
    trainingDays,
    progressCheckins,
    progressPhotos,
  ])
    db.delete(table).run();
  db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
  db.insert(exercises)
    .values({ id: 'bench', name: 'Bench', category: 'chest', equipment: 'barbell' })
    .run();
  db.insert(workoutDays).values({ id: 'push', routineId: 'r', name: 'Push', orderIndex: 0 }).run();
};

let seq = 0;
const logSession = (
  completedAt: Date,
  sets: { weightKg: number; reps: number; rir?: number; isWarmup?: boolean }[],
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
      durationSeconds: 3600,
    })
    .run();
  sets.forEach((s, i) =>
    db
      .insert(setLogs)
      .values({
        id: `${id}-set-${i}`,
        workoutLogId: id,
        exerciseId: 'bench',
        setNumber: i + 1,
        weightKg: s.weightKg,
        reps: s.reps,
        rir: s.rir ?? 2,
        isWarmup: s.isWarmup ?? false,
        createdAt: new Date(completedAt.getTime() - 3600_000 + i * 60_000),
      })
      .run(),
  );
  return id;
};

const nov = (d: number) => new Date(2026, 10, d, 18);

describe('highlightSources', () => {
  beforeEach(wipe);

  it("reads only the owner's completed sessions that ended in the period, warm-ups out", () => {
    logSession(new Date(2026, 9, 31, 18), [{ weightKg: 100, reps: 5 }]);
    const inside = logSession(nov(10), [
      { weightKg: 60, reps: 10, isWarmup: true },
      { weightKg: 100, reps: 5 },
      { weightKg: 100, reps: 5 },
    ]);
    logSession(new Date(2026, 11, 1, 9), [{ weightKg: 100, reps: 5 }]);
    logSession(nov(12), [{ weightKg: 100, reps: 5 }], { status: 'in_progress' });
    logSession(nov(13), [{ weightKg: 100, reps: 5 }], { userId: OTHER });

    const s = highlightSources(U, NOV, opts);
    expect(s.sessions).toEqual([
      expect.objectContaining({ id: inside, dayName: 'Push', setCount: 2, volumeKg: 1000 }),
    ]);
    expect([...s.byExercise.keys()]).toEqual(['bench']);
    expect(s.byExercise.get('bench')?.map((x) => x.logId)).toEqual([inside]);
    expect(s.byExercise.get('bench')?.[0].sets).toHaveLength(2);
    expect(s.names.get('bench')).toBe('Bench');
  });

  it("reads the records against the exercise's whole history, before the period too", () => {
    logSession(new Date(2026, 9, 1, 18), [{ weightKg: 100, reps: 5 }]);
    logSession(new Date(2026, 9, 8, 18), [{ weightKg: 100, reps: 5 }]);
    const record = logSession(nov(3), [{ weightKg: 110, reps: 5 }]);
    const s = highlightSources(U, NOV, opts);
    expect(s.records.get(record)?.[0]).toMatchObject({ exerciseId: 'bench', name: 'Bench' });
    expect(buildHighlights(s).records?.count).toBe(1);
  });

  it('bounds the body, the diary, the marks, the days and the check-ins to the period', () => {
    db.insert(bodyMetrics)
      .values([
        { id: 'w0', userId: U, date: '2026-10-31', weightKg: 90 },
        { id: 'w1', userId: U, date: '2026-11-01', weightKg: 80 },
        { id: 'w2', userId: OTHER, date: '2026-11-02', weightKg: 70 },
      ])
      .run();
    db.insert(foodLogs)
      .values([
        {
          id: 'f1',
          userId: U,
          date: '2026-11-05',
          meal: 'lunch',
          name: 'Rice',
          kcal: 500,
          proteinG: 10,
        },
        {
          id: 'f2',
          userId: U,
          date: '2026-11-05',
          meal: 'dinner',
          name: 'Fish',
          kcal: 400,
          proteinG: 40,
        },
        { id: 'f3', userId: U, date: '2026-12-01', meal: 'lunch', name: 'Rice', kcal: 500 },
      ])
      .run();
    db.insert(dayMarks)
      .values([
        { id: 'm1', userId: U, date: '2026-11-30', kind: 'food', status: 'fasted' },
        { id: 'm2', userId: U, date: '2026-12-01', kind: 'food', status: 'unknown' },
      ])
      .run();
    db.insert(trainingDays)
      .values([
        { id: 't1', userId: U, date: '2026-11-04', status: 'skipped' },
        { id: 't2', userId: U, date: '2026-12-04', status: 'skipped' },
      ])
      .run();
    db.insert(progressCheckins)
      .values([
        { id: 'c1', userId: U, date: '2026-11-02' },
        { id: 'c2', userId: U, date: '2026-12-02' },
      ])
      .run();
    db.insert(progressPhotos)
      .values([
        { id: 'p1', userId: U, checkinId: 'c1', uri: 'a', thumbUri: 'a', takenAt: nov(2) },
        { id: 'p2', userId: U, checkinId: 'c2', uri: 'b', thumbUri: 'b', takenAt: nov(2) },
      ])
      .run();

    const s = highlightSources(U, NOV, opts);
    expect(s.weighIns).toEqual([{ date: '2026-11-01', weightKg: 80 }]);
    expect(s.food).toEqual([{ date: '2026-11-05', kcal: 900, proteinG: 50, entries: 2 }]);
    expect(s.marks).toEqual([{ date: '2026-11-30', kind: 'food', status: 'fasted' }]);
    expect(s.trainingDays).toEqual([{ date: '2026-11-04', status: 'skipped' }]);
    expect(s.checkins.map((c) => c.id)).toEqual(['c1']);
    expect(s.media.map((m) => m.id)).toEqual(['p1']);
    expect(buildHighlights(s).nutrition).toMatchObject({ daysLogged: 2, avgKcal: 450 });
  });
});
