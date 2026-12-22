import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  bodyGoals,
  bodyMeasurements,
  bodyMetrics,
  dayMarks,
  exercises,
  foodLogs,
  injuries,
  injuryUpdates,
  programs,
  progressCheckins,
  progressPhotos,
  setLogs,
  trainingDays,
  userPrograms,
  users,
  waterLogs,
  workoutDays,
  workoutLogs,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { buildTimelineExport, mediaTotalsQuery, TIMELINE_EXPORT_VERSION } =
  await import('./timeline-export');

const U = 'u-1';
const OTHER = 'u-2';
const at = (day: number, hour = 18) => new Date(2026, 10, day, hour);
const OPTS = {
  locale: 'en' as const,
  today: '2026-11-30',
  displayUnits: { body: 'lb' as const, equipment: 'kg' as const },
  now: new Date(Date.UTC(2026, 10, 30, 12)),
};

type Day = { date: string; marks?: Record<string, string>; events: Record<string, unknown>[] };
const dayOf = (doc: { days: Day[] }, date: string) => doc.days.find((d) => d.date === date);

beforeAll(() => {
  db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
  db.insert(exercises)
    .values([
      { id: 'bench', name: 'Bench', category: 'chest', equipment: 'barbell' },
      { id: 'row', name: 'Row', category: 'back', equipment: 'dumbbell' },
    ])
    .run();
  db.insert(programs).values({ id: 'p', name: 'Strength block' }).run();
  db.insert(userPrograms)
    .values({ id: 'up', userId: U, programId: 'p', status: 'active', startedAt: at(1, 9) })
    .run();
  db.insert(workoutDays).values({ id: 'push', routineId: 'r', name: 'Push', orderIndex: 0 }).run();
  const session = (id: string, userId: string, day: number, status = 'completed' as const) =>
    db
      .insert(workoutLogs)
      .values({
        id,
        userId,
        userProgramId: 'up',
        workoutDayId: 'push',
        weekNumber: 2,
        status,
        startedAt: at(day, 17),
        completedAt: status === 'completed' ? at(day) : null,
        durationSeconds: 3600,
        notes: 'Felt strong',
      })
      .run();
  session('log-1', U, 3);
  session('log-other', OTHER, 3);
  db.insert(workoutLogs)
    .values({
      id: 'log-open',
      userId: U,
      userProgramId: 'up',
      workoutDayId: 'push',
      weekNumber: 2,
      status: 'in_progress',
      startedAt: at(4, 17),
    })
    .run();
  db.insert(setLogs)
    .values([
      {
        id: 's0',
        workoutLogId: 'log-1',
        exerciseId: 'bench',
        setNumber: 1,
        weightKg: 40,
        reps: 10,
        isWarmup: true,
        createdAt: at(3, 17),
      },
      {
        id: 's1',
        workoutLogId: 'log-1',
        exerciseId: 'bench',
        setNumber: 2,
        weightKg: 100,
        reps: 5,
        rir: 1,
        load: { kind: 'barbell', barKg: 20, platesKg: [20, 20] },
        createdAt: new Date(at(3, 17).getTime() + 60_000),
      },
      {
        id: 's2',
        workoutLogId: 'log-1',
        exerciseId: 'row',
        setNumber: 1,
        weightKg: 30,
        reps: 10,
        isFailure: true,
        load: { kind: 'dumbbell', perHandKg: 30, hands: 2 },
        createdAt: new Date(at(3, 17).getTime() + 120_000),
      },
      {
        id: 's-other',
        workoutLogId: 'log-other',
        exerciseId: 'bench',
        setNumber: 1,
        weightKg: 999,
        reps: 1,
      },
    ])
    .run();
  db.insert(bodyMetrics)
    .values([
      { id: 'w1', userId: U, date: '2026-11-03', weightKg: 82.4, bodyFatPct: 15, note: 'AM' },
      { id: 'w-other', userId: OTHER, date: '2026-11-03', weightKg: 120 },
    ])
    .run();
  db.insert(bodyMeasurements)
    .values({ id: 'm1', userId: U, date: '2026-11-03', site: 'waist', valueCm: 84.5 })
    .run();
  db.insert(bodyGoals)
    .values({
      id: 'g1',
      userId: U,
      phase: 'cut',
      startDate: '2026-11-01',
      startWeightKg: 83,
      rateKgPerWeek: -0.5,
      durationWeeks: 8,
      checkinWeekday: 2,
      targetKcal: 2200,
      proteinG: 180,
      fatG: 70,
      carbsG: 210,
      adjustments: [],
      createdAt: at(1, 8),
    })
    .run();
  db.insert(foodLogs)
    .values([
      {
        id: 'f1',
        userId: U,
        date: '2026-11-03',
        meal: 'breakfast',
        name: 'Oats',
        grams: 80,
        kcal: 300,
        proteinG: 10,
        carbsG: 54,
        fatG: 5,
        fiberG: 8,
      },
      {
        id: 'f2',
        userId: U,
        date: '2026-11-03',
        meal: 'dinner',
        name: 'Chicken',
        grams: 200,
        kcal: 330,
        proteinG: 62,
        fatG: 7,
      },
      // A copied meal plan: planned, not history.
      { id: 'f-future', userId: U, date: '2026-12-05', meal: 'lunch', name: 'Rice', kcal: 400 },
    ])
    .run();
  db.insert(waterLogs)
    .values([
      { id: 'wa1', userId: U, date: '2026-11-03', ml: 500 },
      { id: 'wa2', userId: U, date: '2026-11-03', ml: 250 },
    ])
    .run();
  db.insert(dayMarks)
    .values({ id: 'dm1', userId: U, date: '2026-11-05', kind: 'food', status: 'unknown' })
    .run();
  db.insert(trainingDays)
    .values({ id: 'td1', userId: U, date: '2026-11-06', status: 'skipped', skipReason: 'sick' })
    .run();
  db.insert(injuries)
    .values({
      id: 'i1',
      userId: U,
      region: 'shoulder',
      side: 'left',
      startedOn: '2026-11-02',
      pain: 4,
      triggers: 'Overhead press',
    })
    .run();
  db.insert(injuryUpdates)
    .values({
      id: 'iu1',
      userId: U,
      injuryId: 'i1',
      date: '2026-11-04',
      trend: 'better',
      pain: 2,
      note: 'Less sore',
    })
    .run();
  db.insert(progressCheckins)
    .values({ id: 'c1', userId: U, date: '2026-11-03', note: 'Morning', createdAt: at(3, 8) })
    .run();
  db.insert(progressPhotos)
    .values([
      {
        id: 'ph1',
        userId: U,
        uri: 'file:///secret/progress/ph1.jpg',
        thumbUri: 'file:///secret/progress/ph1-thumb.jpg',
        takenAt: at(3, 8),
        checkinId: 'c1',
        kind: 'photo',
        pose: 'front',
        byteSize: 800_000,
      },
      {
        id: 'v1',
        userId: U,
        uri: 'file:///secret/progress/v1.mp4',
        thumbUri: '',
        takenAt: at(3, 9),
        checkinId: 'c1',
        kind: 'video',
        durationMs: 9000,
        byteSize: 9_000_000,
      },
    ])
    .run();
});

describe('buildTimelineExport', () => {
  // Owner's request, 2026-12-21: the Metrics tab's file, built to be read by a person or an AI.
  it('opens on a header that says what the file is and its units', () => {
    const doc = buildTimelineExport(U, OPTS);
    expect(doc).toMatchObject({
      format: 'metri-timeline',
      version: TIMELINE_EXPORT_VERSION,
      app: 'metri',
      exportedAt: '2026-11-30T12:00:00.000Z',
      units: { weight: 'kg', length: 'cm', energy: 'kcal', water: 'ml' },
      displayUnits: { body: 'lb', equipment: 'kg' },
      range: { first: '2026-11-01', last: '2026-11-06' },
      media: { included: false, clips: false },
      counts: { sessions: 1, workingSets: 2, weighIns: 1, photos: 1, clips: 1, injuries: 1 },
    });
    expect(doc.readme.length).toBeGreaterThan(0);
  });

  it('lists the days oldest first, each with what happened on it', () => {
    const doc = buildTimelineExport(U, OPTS);
    const dates = doc.days.map((d) => d.date);
    expect(dates).toEqual([...dates].sort());
    expect(dayOf(doc, '2026-11-01')?.events.map((e) => e.type)).toEqual(['program', 'phase']);
    expect(dayOf(doc, '2026-11-02')?.events[0]).toMatchObject({
      type: 'injury',
      edge: 'start',
      region: 'shoulder',
      pain: 4,
      triggers: 'Overhead press',
    });
    expect(dayOf(doc, '2026-11-04')?.events[0]).toMatchObject({
      type: 'injury',
      edge: 'update',
      trend: 'better',
      note: 'Less sore',
    });
    expect(dayOf(doc, '2026-11-05')?.marks).toEqual({ food: 'unknown' });
    expect(dayOf(doc, '2026-11-06')?.events).toEqual([
      { type: 'trainingDay', status: 'skipped', skipReason: 'sick', note: null },
    ]);
    // Nothing after today: a copied meal plan is planned.
    expect(dates.some((d) => d > OPTS.today)).toBe(false);
  });

  it('carries every set of a session, warm-ups marked and out of the totals', () => {
    const doc = buildTimelineExport(U, OPTS);
    const session = dayOf(doc, '2026-11-03')?.events.find((e) => e.type === 'session');
    expect(session).toMatchObject({
      id: 'log-1',
      program: 'Strength block',
      split: 'Push',
      week: 2,
      durationSeconds: 3600,
      notes: 'Felt strong',
      workingSets: 2,
      // 100 × 5 + two dumbbells of 30 × 10.
      volumeKg: 1100,
    });
    expect(session?.exercises).toEqual([
      expect.objectContaining({
        exerciseId: 'bench',
        sets: [
          expect.objectContaining({ set: 1, warmup: true, weightKg: 40, reps: 10 }),
          expect.objectContaining({
            set: 2,
            warmup: false,
            weightKg: 100,
            reps: 5,
            rir: 1,
            load: { kind: 'barbell', barKg: 20, platesKg: [20, 20] },
          }),
        ],
      }),
      expect.objectContaining({
        exerciseId: 'row',
        sets: [expect.objectContaining({ failure: true, weightKg: 30 })],
      }),
    ]);
  });

  it('reads the body, the diary and the water of a day in stored units', () => {
    const doc = buildTimelineExport(U, OPTS);
    const events = dayOf(doc, '2026-11-03')?.events ?? [];
    expect(events.find((e) => e.type === 'weighIn')).toMatchObject({
      weightKg: 82.4,
      bodyFatPct: 15,
      note: 'AM',
      avg7Kg: 82.4,
      avg7Count: 1,
      weekChangeKg: null,
    });
    expect(events.find((e) => e.type === 'measurements')).toMatchObject({
      sites: [{ site: 'waist', valueCm: 84.5, changeCm: null }],
    });
    expect(events.find((e) => e.type === 'food')).toMatchObject({
      kcal: 630,
      proteinG: 72,
      targetKcal: 2200,
      phaseId: 'g1',
      mark: null,
      meals: [
        { meal: 'breakfast', kcal: 300 },
        { meal: 'dinner', kcal: 330 },
      ],
      entries: [
        expect.objectContaining({ name: 'Oats', grams: 80, kcal: 300 }),
        expect.objectContaining({ name: 'Chicken', grams: 200 }),
      ],
    });
    expect(events.find((e) => e.type === 'water')).toEqual({ type: 'water', ml: 750, drinks: 2 });
    expect(doc.phases[0]).toMatchObject({
      id: 'g1',
      phase: 'cut',
      targets: { kcal: 2200, proteinG: 180, fatG: 70, carbsG: 210 },
    });
  });

  it('describes the photos, never their paths, and names their files when they ride along', () => {
    const plain = buildTimelineExport(U, OPTS);
    const text = JSON.stringify(plain);
    expect(text).not.toContain('secret');
    expect(text).not.toContain('file://');
    const checkin = dayOf(plain, '2026-11-03')?.events.find((e) => e.type === 'checkin');
    expect(checkin).toMatchObject({
      note: 'Morning',
      photos: 1,
      clips: 1,
      items: [
        expect.objectContaining({ kind: 'photo', pose: 'front', bytes: 800_000, file: null }),
        expect.objectContaining({ kind: 'video', durationMs: 9000, file: null }),
      ],
    });

    const zipped = buildTimelineExport(U, {
      ...OPTS,
      files: new Map([['ph1', '2026-11-03/front.jpg']]),
    });
    expect(zipped.media).toEqual({ included: true, clips: false });
    const items = (dayOf(zipped, '2026-11-03')?.events.find((e) => e.type === 'checkin')?.items ??
      []) as { file: string | null }[];
    expect(items.map((i) => i.file)).toEqual(['2026-11-03/front.jpg', null]);
  });

  it('is the owner’s alone', () => {
    const text = JSON.stringify(buildTimelineExport(U, OPTS));
    expect(text).not.toContain('999');
    expect(text).not.toContain('log-other');
    expect(buildTimelineExport(OTHER, OPTS).counts.weighIns).toBe(1);
    expect(buildTimelineExport('nobody', OPTS)).toMatchObject({ range: null, days: [] });
  });
});

describe('mediaTotalsQuery', () => {
  it('counts and sums the owner’s photos and clips per kind', () => {
    const rows = mediaTotalsQuery(U).all();
    expect(rows.sort((a, b) => a.kind.localeCompare(b.kind))).toEqual([
      { kind: 'photo', n: 1, bytes: 800_000 },
      { kind: 'video', n: 1, bytes: 9_000_000 },
    ]);
    expect(mediaTotalsQuery(OTHER).all()).toEqual([]);
  });
});
