import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  bodyGoals,
  bodyMeasurements,
  bodyMetrics,
  exercises,
  foodLogs,
  programs,
  progressPhotos,
  routines,
  setLogs,
  trainingDays,
  userPrograms,
  users,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
  workoutLogs,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { inboxInputs, startedSteps } = await import('./inbox.repo');
const { inboxMessages } = await import('./rules');

const U = 'u1';
const UP = 'up1';
/** A Wednesday. */
const TODAY = '2026-12-02';

/** Local 18:00 of a November or December 2026 day. */
const on = (month: 11 | 12, day: number) => new Date(2026, month - 1, day, 18);

/**
 * Enrolled 2026-10-01 on Mon / Wed / Fri, in week 1 of its SECOND phase (bench
 * and squat; the first planned curls). Last trained Friday 2026-11-27 (the
 * calendar marked it; Monday is an automatic miss), last weighed 2026-11-20, a
 * cut running since October.
 */
const seed = (status: 'active' | 'paused' = 'active') => {
  db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
  db.insert(exercises)
    .values([
      { id: 'bench', name: 'Bench', category: 'chest', primaryMuscles: ['chest'] },
      { id: 'squat', name: 'Squat', category: 'legs', primaryMuscles: ['quads', 'glutes'] },
      { id: 'curl', name: 'Curl', category: 'arms', primaryMuscles: ['biceps'] },
    ])
    .run();
  db.insert(programs).values({ id: 'prog', name: 'P', isCustom: true, userId: U }).run();
  db.insert(routines)
    .values([
      { id: 'r1', programId: 'prog', name: '1', orderIndex: 0, userProgramId: UP },
      { id: 'r2', programId: 'prog', name: '2', orderIndex: 1, userProgramId: UP },
    ])
    .run();
  db.insert(workoutDays)
    .values([
      { id: 'd1', routineId: 'r1', name: 'A', weekday: 2, userProgramId: UP },
      { id: 'd2', routineId: 'r2', name: 'B', weekday: 2, userProgramId: UP },
      { id: 'd3', routineId: 'r2', name: 'C', weekday: 4, userProgramId: UP },
    ])
    .run();
  db.insert(workoutDayExercises)
    .values([
      { id: 's1', workoutDayId: 'd1', exerciseId: 'curl', orderIndex: 0 },
      { id: 's2', workoutDayId: 'd2', exerciseId: 'bench', orderIndex: 0 },
      { id: 's3', workoutDayId: 'd3', exerciseId: 'bench', orderIndex: 0 },
      { id: 's4', workoutDayId: 'd3', exerciseId: 'squat', orderIndex: 1 },
    ])
    .run();
  const week = (id: string, slot: string, weekNumber: number, sets: number) => ({
    id,
    workoutDayExerciseId: slot,
    weekNumber,
    sets,
    reps: 8,
  });
  db.insert(weekConfigs)
    .values([
      week('c1', 's1', 1, 9),
      week('c2', 's2', 1, 3),
      // A top set and back-offs: the groups' sets, never the flat column.
      {
        ...week('c3', 's3', 1, 1),
        setGroups: [
          { sets: 1, reps: 5 },
          { sets: 3, reps: 8 },
        ],
      },
      week('c4', 's4', 1, 5),
      week('c5', 's2', 2, 6),
    ])
    .run();
  db.insert(userPrograms)
    .values({
      id: UP,
      userId: U,
      programId: 'prog',
      status,
      startedAt: new Date(2026, 9, 1, 9),
      currentRoutineId: 'r2',
      trainingWeekdays: [2, 4, 6],
    })
    .run();
  const log = (id: string, userId: string, state: 'completed' | 'in_progress', at: Date) =>
    ({
      id,
      userId,
      userProgramId: UP,
      workoutDayId: 'd2',
      weekNumber: 1,
      status: state,
      startedAt: at,
      completedAt: state === 'completed' ? at : null,
    }) as const;
  db.insert(workoutLogs)
    .values([
      log('done', U, 'completed', on(11, 27)),
      log('early', U, 'completed', on(11, 10)),
      // Open today, and someone else's: neither is the lifter's last session.
      log('open', U, 'in_progress', on(12, 2)),
      log('theirs', 'u2', 'completed', on(12, 1)),
    ])
    .run();
  const set = (id: string, workoutLogId: string, at: Date, isWarmup = false) => ({
    id,
    workoutLogId,
    exerciseId: 'bench',
    setNumber: 1,
    weightKg: 60,
    reps: 8,
    isWarmup,
    createdAt: at,
  });
  db.insert(setLogs)
    .values([
      set('w', 'done', on(11, 27), true),
      set('a', 'done', on(11, 27)),
      set('b', 'done', on(11, 27)),
      // Before the two weeks the rules read.
      set('c', 'early', on(11, 10)),
    ])
    .run();
  db.insert(trainingDays)
    .values([
      { id: 't1', userId: U, date: '2026-11-27', status: 'trained', workoutLogId: 'done' },
      // The calendar's own miss, someone else's day and a rest planned ahead say nothing.
      { id: 't2', userId: U, date: '2026-11-30', status: 'skipped' },
      { id: 't3', userId: 'u2', date: '2026-12-01', status: 'trained' },
      { id: 't4', userId: U, date: '2026-12-05', status: 'rest' },
    ])
    .run();
  db.insert(bodyMetrics)
    .values([
      { id: 'm1', userId: U, date: '2026-11-20', weightKg: 80 },
      // A tape-only day is no weigh-in.
      { id: 'm2', userId: U, date: '2026-11-28', weightKg: null, bodyFatPct: 18 },
    ])
    .run();
  db.insert(bodyGoals)
    .values({
      id: 'g',
      userId: U,
      phase: 'cut',
      startDate: '2026-10-05',
      startWeightKg: 82,
      rateKgPerWeek: 0.5,
      durationWeeks: 12,
      checkinWeekday: 2,
      targetKcal: 2100,
      proteinG: 160,
      fatG: 70,
      carbsG: 200,
    })
    .run();
  const meal = (id: string, date: string) => ({
    id,
    userId: U,
    date,
    meal: 'lunch' as const,
    name: 'Rice',
    kcal: 500,
    proteinG: 10,
    carbsG: 100,
    fatG: 2,
    fiberG: 1,
  });
  db.insert(foodLogs)
    .values([meal('f0', '2026-11-24'), meal('f1', '2026-11-25'), meal('f2', TODAY)])
    .run();
};

const clear = () => {
  for (const t of [
    progressPhotos,
    bodyMeasurements,
    foodLogs,
    bodyGoals,
    bodyMetrics,
    setLogs,
    trainingDays,
    workoutLogs,
    userPrograms,
    weekConfigs,
    workoutDayExercises,
    workoutDays,
    routines,
    programs,
    exercises,
    users,
  ]) {
    db.delete(t).run();
  }
};

describe('inboxInputs', () => {
  beforeEach(clear);

  it('reads what the rules need, and only that', () => {
    seed();
    const inputs = inboxInputs(U, TODAY);
    expect(inputs.program).toEqual({
      startedOn: '2026-10-01',
      weekdays: [2, 4, 6],
      exerciseIds: expect.arrayContaining(['bench', 'squat']),
      // This week's prescription of the current phase, never week 2's or the first phase's.
      plannedSets: expect.arrayContaining([
        { exerciseId: 'bench', sets: 3 },
        { exerciseId: 'bench', sets: 4 },
        { exerciseId: 'squat', sets: 5 },
      ]),
    });
    // The current phase's exercises, each once — never the first phase's curl.
    expect(inputs.program?.exerciseIds).toHaveLength(2);
    expect(inputs.program?.plannedSets).toHaveLength(3);
    expect(inputs.lastSessionOn).toBe('2026-11-27');
    expect(inputs.lastMarkOn).toBe('2026-11-27');
    expect(inputs.sets).toHaveLength(2);
    expect(inputs.phase).toEqual({ startDate: '2026-10-05', targetKcal: 2100, proteinG: 160 });
    expect(inputs.food.map((f) => f.date)).toEqual(['2026-11-25']);
    expect(inputs.lastWeighInOn).toBe('2026-11-20');
    expect(inputs.index.get('squat')?.primary).toEqual(['quads', 'glutes']);
  });

  it('asks nothing of a paused program', () => {
    seed('paused');
    expect(inboxInputs(U, TODAY).program).toBeNull();
  });

  it('feeds the rules end to end', () => {
    seed();
    expect(inboxMessages(inboxInputs(U, TODAY)).map((m) => m.id)).toEqual([
      'not-training:2026-11-30',
      'weigh-in:2026-11-30',
      'volume-none:2026-11-30',
      // The first week of December: November held a finished session.
      'highlights:2026-11',
      'roadmap',
      'quiz',
    ]);
    expect(inboxInputs(U, '2026-12-08').closed).toBeNull();
  });

  // A day the lifter marked themselves is their word on it: a sick day stops the nudge.
  it("counts the lifter's own mark, a skip with a reason included", () => {
    seed();
    db.insert(trainingDays)
      .values({ id: 't5', userId: U, date: '2026-12-01', status: 'skipped', skipReason: 'sick' })
      .run();
    const inputs = inboxInputs(U, TODAY);
    expect(inputs.lastMarkOn).toBe('2026-12-01');
    expect(inboxMessages(inputs).map((m) => m.rule)).not.toContain('not-training');
  });
});

describe('startedSteps', () => {
  beforeEach(clear);

  it('checks off each first step the data shows done', () => {
    seed();
    // No profile filled in (the seed's lifter skipped it) and no photo yet.
    expect([...startedSteps(U)].sort()).toEqual([
      'food',
      'phase',
      'program',
      'weigh-in',
      'workout',
    ]);
  });

  it('finds nothing done for a fresh lifter, whose open session and bare note are not steps', () => {
    db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
    db.insert(workoutLogs)
      .values({
        id: 'open',
        userId: U,
        userProgramId: UP,
        workoutDayId: 'd',
        weekNumber: 1,
        status: 'in_progress',
        startedAt: on(12, 2),
      })
      .run();
    db.insert(bodyMetrics).values({ id: 'n', userId: U, date: TODAY, note: 'slept badly' }).run();
    // Someone else's rows are theirs.
    db.insert(foodLogs)
      .values({
        id: 'f',
        userId: 'u2',
        date: TODAY,
        meal: 'lunch',
        name: 'Rice',
        kcal: 500,
        proteinG: 10,
        carbsG: 100,
        fatG: 2,
      })
      .run();
    expect([...startedSteps(U)]).toEqual([]);
  });

  it('counts a full profile, a tape-only check-in, a paused program, an ended phase and a photo', () => {
    db.insert(users)
      .values({
        id: U,
        email: null,
        authKind: 'local',
        sex: 'female',
        age: 31,
        heightCm: 165,
        weightKg: 62,
      })
      .run();
    db.insert(bodyMeasurements)
      .values({ id: 'm', userId: U, date: TODAY, site: 'waist', valueCm: 70 })
      .run();
    db.insert(userPrograms)
      .values({ id: UP, userId: U, programId: 'prog', status: 'paused' })
      .run();
    db.insert(bodyGoals)
      .values({
        id: 'g',
        userId: U,
        phase: 'maintain',
        startDate: '2026-09-01',
        startWeightKg: 62,
        rateKgPerWeek: 0,
        durationWeeks: 8,
        checkinWeekday: 2,
        targetKcal: 2000,
        proteinG: 120,
        fatG: 60,
        carbsG: 240,
        endedAt: new Date(2026, 10, 1),
      })
      .run();
    db.insert(progressPhotos)
      .values({
        id: 'p',
        userId: U,
        uri: 'file://p.jpg',
        thumbUri: 'file://t.jpg',
        takenAt: on(12, 1),
      })
      .run();
    expect([...startedSteps(U)].sort()).toEqual([
      'phase',
      'photo',
      'profile',
      'program',
      'weigh-in',
    ]);
  });

  it('leaves the profile open while any of its four numbers is missing', () => {
    db.insert(users)
      .values({ id: U, email: null, authKind: 'local', sex: 'male', age: 40, heightCm: 180 })
      .run();
    expect(startedSteps(U).has('profile')).toBe(false);
  });
});
