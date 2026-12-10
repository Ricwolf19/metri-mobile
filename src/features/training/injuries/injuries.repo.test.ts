import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  exercises,
  injuries,
  injuryUpdates,
  routines,
  userPrograms,
  users,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const {
  activeInjuriesQuery,
  addInjuryUpdate,
  createInjury,
  deleteInjury,
  firstInjuryDay,
  getInjury,
  injuriesQuery,
  injuryUpdatesQuery,
  reopenInjury,
  resolveInjury,
  timelineInjuriesQuery,
  timelineInjuryUpdatesQuery,
  updateInjury,
} = await import('./injuries.repo');
const { adaptProgram, changeAdaptation, exposedExercises, remainingProgramSlots, undoAdaptation } =
  await import('./adapt.repo');
const { makeLockIndex } = await import('./locks');

const U = 'u-1';
const OTHER = 'u-2';

const wipe = () => {
  for (const t of [
    injuryUpdates,
    injuries,
    weekConfigs,
    workoutDayExercises,
    workoutDays,
    routines,
    userPrograms,
    exercises,
    users,
  ])
    db.delete(t).run();
};

describe('problems and their updates', () => {
  beforeEach(() => {
    wipe();
    db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
  });

  it('records a problem, keeping a side only where the region has two', () => {
    const back = createInjury(U, {
      region: 'lumbar',
      side: 'left',
      startedOn: '2026-12-01',
      pain: 6.4,
      triggers: '  bending over ',
      notes: '',
    });
    expect(getInjury(U, back.id)).toMatchObject({
      region: 'lumbar',
      side: null,
      pain: 6,
      triggers: 'bending over',
      notes: null,
      resolvedOn: null,
    });
    const knee = createInjury(U, {
      region: 'knee',
      side: 'right',
      startedOn: '2026-12-02',
      pain: 14,
    });
    expect(getInjury(U, knee.id)).toMatchObject({ side: 'right', pain: 10 });
  });

  it('lists the active problems first, oldest first, then the past ones newest first', () => {
    const a = createInjury(U, { region: 'knee', side: 'left', startedOn: '2026-11-01', pain: 3 });
    const b = createInjury(U, { region: 'lumbar', side: null, startedOn: '2026-12-01', pain: 5 });
    const c = createInjury(U, { region: 'elbow', side: 'right', startedOn: '2026-10-01', pain: 2 });
    const d = createInjury(U, { region: 'ankle', side: 'left', startedOn: '2026-09-01', pain: 2 });
    resolveInjury(U, a.id, { resolvedOn: '2026-11-20', resolution: 'Physio, three weeks' });
    resolveInjury(U, d.id, { resolvedOn: '2026-09-20', resolution: null });

    expect(
      injuriesQuery(U)
        .all()
        .map((r) => r.id),
    ).toEqual([c.id, b.id, a.id, d.id]);
    expect(
      activeInjuriesQuery(U)
        .all()
        .map((r) => r.id),
    ).toEqual([c.id, b.id]);
    expect(getInjury(U, a.id)).toMatchObject({
      resolvedOn: '2026-11-20',
      resolution: 'Physio, three weeks',
    });
  });

  it('reopens a resolved problem, and edits one in place', () => {
    const back = createInjury(U, {
      region: 'lumbar',
      side: null,
      startedOn: '2026-12-01',
      pain: 5,
    });
    resolveInjury(U, back.id, { resolvedOn: '2026-12-08', resolution: 'Rest' });
    reopenInjury(U, back.id);
    expect(getInjury(U, back.id)).toMatchObject({ resolvedOn: null, resolution: null });
    updateInjury(U, back.id, {
      region: 'upper_back',
      side: null,
      startedOn: '2026-11-30',
      pain: 4,
      notes: 'Desk days',
    });
    expect(getInjury(U, back.id)).toMatchObject({
      region: 'upper_back',
      startedOn: '2026-11-30',
      pain: 4,
      notes: 'Desk days',
    });
  });

  it("adds updates newest first, and never to another lifter's problem", () => {
    const back = createInjury(U, {
      region: 'lumbar',
      side: null,
      startedOn: '2026-12-01',
      pain: 5,
    });
    addInjuryUpdate(U, back.id, { date: '2026-12-03', trend: 'same', pain: 5 });
    addInjuryUpdate(U, back.id, { date: '2026-12-06', trend: 'better', pain: 3, note: ' Easier ' });
    expect(
      addInjuryUpdate(OTHER, back.id, { date: '2026-12-06', trend: 'worse', pain: 9 }),
    ).toBeNull();

    expect(
      injuryUpdatesQuery(U, back.id)
        .all()
        .map((u) => [u.date, u.trend, u.pain, u.note]),
    ).toEqual([
      ['2026-12-06', 'better', 3, 'Easier'],
      ['2026-12-03', 'same', 5, null],
    ]);
  });

  it('deletes a problem with its updates, the owner only', () => {
    const back = createInjury(U, {
      region: 'lumbar',
      side: null,
      startedOn: '2026-12-01',
      pain: 5,
    });
    addInjuryUpdate(U, back.id, { date: '2026-12-03', trend: 'same', pain: 5 });
    deleteInjury(OTHER, back.id);
    expect(getInjury(U, back.id)).not.toBeNull();
    deleteInjury(U, back.id);
    expect(getInjury(U, back.id)).toBeNull();
    expect(db.select().from(injuryUpdates).all()).toEqual([]);
  });

  it("reads the timeline's window: starts and ends in it, updates with their problem", () => {
    const old = createInjury(U, { region: 'knee', side: 'left', startedOn: '2026-08-01', pain: 3 });
    resolveInjury(U, old.id, { resolvedOn: '2026-12-02', resolution: null });
    const gone = createInjury(U, { region: 'hip', side: 'left', startedOn: '2026-07-01', pain: 3 });
    resolveInjury(U, gone.id, { resolvedOn: '2026-07-20', resolution: null });
    const back = createInjury(U, {
      region: 'lumbar',
      side: null,
      startedOn: '2026-12-01',
      pain: 5,
    });
    addInjuryUpdate(U, back.id, { date: '2026-12-04', trend: 'worse', pain: 7 });
    addInjuryUpdate(U, old.id, { date: '2026-08-10', trend: 'better', pain: 1 });

    expect(
      timelineInjuriesQuery(U, '2026-11-01')
        .all()
        .map((r) => r.id)
        .sort(),
    ).toEqual([old.id, back.id].sort());
    expect(timelineInjuryUpdatesQuery(U, '2026-11-01').all()).toEqual([
      expect.objectContaining({ injuryId: back.id, trend: 'worse', region: 'lumbar' }),
    ]);
    expect(firstInjuryDay(U)).toBe('2026-07-01');
    expect(firstInjuryDay(OTHER)).toBeNull();
  });
});

describe('adapting the running program', () => {
  const UP = 'up-1';

  beforeEach(() => {
    wipe();
    db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
    db.insert(exercises)
      .values([
        { id: 'barbell-back-squat', name: 'Squat', category: 'legs', primaryMuscles: ['quads'] },
        { id: 'deadlift', name: 'Deadlift', category: 'back', primaryMuscles: ['lower_back'] },
        { id: 'leg-press', name: 'Leg press', category: 'legs', primaryMuscles: ['quads'] },
        { id: 'hack-squat', name: 'Hack squat', category: 'legs', primaryMuscles: ['quads'] },
        { id: 'barbell-bench-press', name: 'Bench', category: 'chest', primaryMuscles: ['chest'] },
      ])
      .run();
    db.insert(userPrograms)
      .values({
        id: UP,
        userId: U,
        programId: 'prog',
        status: 'active',
        currentRoutineId: 'r2',
        currentWeek: 1,
      })
      .run();
    db.insert(routines)
      .values([
        { id: 'r1', programId: 'prog', name: 'Base', orderIndex: 0, userProgramId: UP },
        { id: 'r2', programId: 'prog', name: 'Build', orderIndex: 1, userProgramId: UP },
        { id: 'r3', programId: 'prog', name: 'Peak', orderIndex: 2, userProgramId: UP },
        // The template the copy came from: never touched.
        { id: 'tr2', programId: 'prog', name: 'Build', orderIndex: 1, userProgramId: null },
      ])
      .run();
    db.insert(workoutDays)
      .values([
        { id: 'd1', routineId: 'r1', name: 'Legs', orderIndex: 0, userProgramId: UP },
        { id: 'd2a', routineId: 'r2', name: 'Lower A', orderIndex: 0, userProgramId: UP },
        { id: 'd2b', routineId: 'r2', name: 'Lower B', orderIndex: 1, userProgramId: UP },
        { id: 'd3', routineId: 'r3', name: 'Lower', orderIndex: 0, userProgramId: UP },
        { id: 'td2', routineId: 'tr2', name: 'Lower A', orderIndex: 0, userProgramId: null },
      ])
      .run();
    const slot = (id: string, day: string, exerciseId: string, orderIndex: number, rest = 180) => ({
      id,
      workoutDayId: day,
      exerciseId,
      orderIndex,
      defaultRestSeconds: rest,
      alternativeExerciseIds: [] as string[],
      userProgramId: day.startsWith('t') ? null : UP,
    });
    db.insert(workoutDayExercises)
      .values([
        slot('s1', 'd1', 'barbell-back-squat', 0),
        slot('s2a', 'd2a', 'barbell-back-squat', 0),
        slot('s2a-dl', 'd2a', 'deadlift', 1),
        slot('s2b', 'd2b', 'barbell-back-squat', 0),
        slot('s2b-lp', 'd2b', 'leg-press', 1, 120),
        slot('s3', 'd3', 'barbell-back-squat', 0),
        slot('s3-bench', 'd3', 'barbell-bench-press', 1),
        slot('ts2a', 'td2', 'barbell-back-squat', 0),
      ])
      .run();
    db.insert(weekConfigs)
      .values({
        id: 'w-s3',
        workoutDayExerciseId: 's3',
        weekNumber: 1,
        sets: 3,
        reps: 5,
        restSeconds: 240,
      })
      .run();
  });

  const slotEx = (id: string) =>
    db.select().from(workoutDayExercises).where(eq(workoutDayExercises.id, id)).all()[0];
  const back = () =>
    createInjury(U, { region: 'lumbar', side: null, startedOn: '2026-12-01', pain: 5 });

  it('lists what the problem locks in what is left of the program, from the current phase on', () => {
    const problem = back();
    const locks = makeLockIndex([{ ...problem, side: null }], []);
    const rows = remainingProgramSlots(U)!.rows;
    // Phase 1 is behind; the template is not the lifter's program.
    expect(rows.map((r) => r.slot.id)).toEqual([
      's2a',
      's2a-dl',
      's2b',
      's2b-lp',
      's3',
      's3-bench',
    ]);
    const exposed = exposedExercises(rows, locks, problem.id);
    expect(exposed.map((e) => [e.exercise.id, e.slots.map((s) => s.slot.id)])).toEqual([
      ['barbell-back-squat', ['s2a', 's2b', 's3']],
      ['deadlift', ['s2a-dl']],
    ]);
    expect(exposedExercises(rows, locks, 'another-problem')).toEqual([]);
  });

  it('swaps an exercise on every split left at once, and undoes it with the rests it had', () => {
    const problem = back();
    // Lower B already plans the leg press: its squat stays (sets count per exercise).
    expect(adaptProgram(U, problem.id, 'barbell-back-squat', 'leg-press')).toBe(2);
    expect(slotEx('s2a')).toMatchObject({
      exerciseId: 'leg-press',
      alternativeExerciseIds: ['barbell-back-squat'],
    });
    expect(slotEx('s3').exerciseId).toBe('leg-press');
    expect(slotEx('s2b').exerciseId).toBe('barbell-back-squat');
    expect(slotEx('s1').exerciseId).toBe('barbell-back-squat');
    expect(slotEx('ts2a').exerciseId).toBe('barbell-back-squat');
    // The week's rest override was the squat's: the swap drops it, like any cycle swap.
    expect(db.select().from(weekConfigs).all()[0].restSeconds).toBeNull();
    const [record] = getInjury(U, problem.id)!.adaptations!;
    expect(record).toMatchObject({
      fromExerciseId: 'barbell-back-squat',
      toExerciseId: 'leg-press',
      slots: [
        { slotId: 's2a', restSeconds: 180, weekRests: [] },
        { slotId: 's3', restSeconds: 180, weekRests: [{ id: 'w-s3', restSeconds: 240 }] },
      ],
    });

    expect(undoAdaptation(U, problem.id, record.at)).toBe(2);
    expect(slotEx('s2a')).toMatchObject({
      exerciseId: 'barbell-back-squat',
      defaultRestSeconds: 180,
      alternativeExerciseIds: ['leg-press'],
    });
    expect(slotEx('s3').exerciseId).toBe('barbell-back-squat');
    expect(db.select().from(weekConfigs).all()[0].restSeconds).toBe(240);
    expect(getInjury(U, problem.id)!.adaptations).toBeNull();
  });

  it('changes the replacement later, and never undoes a slot the lifter changed by hand', () => {
    const problem = back();
    adaptProgram(U, problem.id, 'barbell-back-squat', 'leg-press');
    const [record] = getInjury(U, problem.id)!.adaptations!;
    expect(changeAdaptation(U, problem.id, record.at, 'hack-squat')).toBe(2);
    expect(slotEx('s2a').exerciseId).toBe('hack-squat');
    expect(getInjury(U, problem.id)!.adaptations![0]).toMatchObject({
      fromExerciseId: 'barbell-back-squat',
      toExerciseId: 'hack-squat',
    });
    // The lifter moved one split on by hand: the undo leaves it.
    db.update(workoutDayExercises)
      .set({ exerciseId: 'barbell-bench-press' })
      .where(eq(workoutDayExercises.id, 's3'))
      .run();
    expect(undoAdaptation(U, problem.id, record.at)).toBe(1);
    expect(slotEx('s2a').exerciseId).toBe('barbell-back-squat');
    expect(slotEx('s3').exerciseId).toBe('barbell-bench-press');
  });

  it("changes nothing without a running program, or on another lifter's problem", () => {
    const problem = back();
    expect(adaptProgram(OTHER, problem.id, 'barbell-back-squat', 'leg-press')).toBe(0);
    db.update(userPrograms).set({ status: 'completed' }).run();
    expect(remainingProgramSlots(U)).toBeNull();
    expect(adaptProgram(U, problem.id, 'barbell-back-squat', 'leg-press')).toBe(0);
    expect(slotEx('s2a').exerciseId).toBe('barbell-back-squat');
  });

  it('keeps the record naming what its slots hold when the program is no longer running', () => {
    const problem = back();
    adaptProgram(U, problem.id, 'barbell-back-squat', 'leg-press');
    const [record] = getInjury(U, problem.id)!.adaptations!;
    db.update(userPrograms).set({ status: 'completed' }).run();
    // Nothing can be swapped: the record must not move on alone, or its undo finds nothing.
    expect(changeAdaptation(U, problem.id, record.at, 'hack-squat')).toBe(0);
    expect(getInjury(U, problem.id)!.adaptations![0].toExerciseId).toBe('leg-press');
    expect(undoAdaptation(U, problem.id, record.at)).toBe(2);
    expect(slotEx('s2a').exerciseId).toBe('barbell-back-squat');
  });

  it("never undoes onto a slot or a week that is not the lifter's own, whatever the record names", () => {
    const problem = back();
    db.insert(users).values({ id: OTHER, email: null, authKind: 'local' }).run();
    db.insert(userPrograms)
      .values({ id: 'up-2', userId: OTHER, programId: 'prog', status: 'active', currentWeek: 1 })
      .run();
    db.insert(routines)
      .values({ id: 'o-r', programId: 'prog', name: 'Base', orderIndex: 0, userProgramId: 'up-2' })
      .run();
    db.insert(workoutDays)
      .values({ id: 'o-d', routineId: 'o-r', name: 'Legs', orderIndex: 0, userProgramId: 'up-2' })
      .run();
    db.insert(workoutDayExercises)
      .values({
        id: 'o-s',
        workoutDayId: 'o-d',
        exerciseId: 'leg-press',
        orderIndex: 0,
        defaultRestSeconds: 90,
        userProgramId: 'up-2',
      })
      .run();
    db.update(workoutDayExercises)
      .set({ exerciseId: 'leg-press' })
      .where(eq(workoutDayExercises.id, 's2a'))
      .run();
    // A record as a hand-edited file could leave it: another lifter's slot, and on the lifter's
    // own slot a week that belongs to another one.
    const forged = {
      fromExerciseId: 'barbell-back-squat',
      toExerciseId: 'leg-press',
      slots: [
        { slotId: 'o-s', restSeconds: 300, weekRests: [] },
        { slotId: 's2a', restSeconds: 150, weekRests: [{ id: 'w-s3', restSeconds: 1 }] },
      ],
      at: 7,
    };
    db.update(injuries)
      .set({ adaptations: [forged] })
      .where(eq(injuries.id, problem.id))
      .run();
    expect(undoAdaptation(U, problem.id, 7)).toBe(1);
    expect(slotEx('s2a')).toMatchObject({
      exerciseId: 'barbell-back-squat',
      defaultRestSeconds: 150,
    });
    expect(slotEx('o-s')).toMatchObject({ exerciseId: 'leg-press', defaultRestSeconds: 90 });
    expect(db.select().from(weekConfigs).all()[0].restSeconds).toBe(240);
    expect(getInjury(U, problem.id)!.adaptations).toBeNull();
  });
});

describe('"Do it anyway" on the session', () => {
  it('is kept on the slot, for the exercise it was held for', async () => {
    const { workoutLogs } = await import('@/db/schema');
    const { overrideSnapshotLock } = await import('../session.repo');
    db.delete(workoutLogs).run();
    db.insert(workoutLogs)
      .values({
        id: 'log-1',
        userId: U,
        userProgramId: 'up-1',
        workoutDayId: 'd-1',
        weekNumber: 1,
        plannedSnapshot: [
          {
            slotId: 'slot-1',
            exerciseId: 'barbell-deadlift',
            name: 'Deadlift',
            setGroups: [{ sets: 3, reps: 5 }],
            restSeconds: 180,
            badges: [],
            alternativeExerciseIds: [],
          },
        ],
      })
      .run();
    overrideSnapshotLock('log-1', 'slot-1', 'barbell-deadlift');
    const [log] = db.select().from(workoutLogs).where(eq(workoutLogs.id, 'log-1')).all();
    expect(log.plannedSnapshot?.[0].lockOverride).toMatchObject({ exerciseId: 'barbell-deadlift' });
    // A slot the session does not hold writes nothing.
    overrideSnapshotLock('log-1', 'slot-x', 'barbell-deadlift');
    expect(db.select().from(workoutLogs).all()[0].plannedSnapshot).toHaveLength(1);
  });
});

describe('validAdaptations', () => {
  it('keeps only well-formed records: an imported file may hold anything', async () => {
    const { validAdaptations } = await import('./adapt.repo');
    const good = {
      fromExerciseId: 'barbell-deadlift',
      toExerciseId: 'leg-press',
      slots: [{ slotId: 's1', restSeconds: null, weekRests: [] }],
      at: 1,
    };
    expect(validAdaptations([good])).toEqual([good]);
    expect(validAdaptations(null)).toEqual([]);
    expect(validAdaptations('[]')).toEqual([]);
    expect(
      validAdaptations([
        good,
        { ...good, at: 'soon' },
        { ...good, slots: [{ slotId: 3, restSeconds: null, weekRests: [] }] },
        { ...good, slots: [{ slotId: 's1', restSeconds: '90', weekRests: [] }] },
        { fromExerciseId: 'x' },
        null,
      ]),
    ).toEqual([good]);
  });
});
