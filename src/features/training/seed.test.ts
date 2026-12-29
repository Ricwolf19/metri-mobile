import { and, eq, gte, inArray, isNull, like, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  exerciseSettings,
  exercises,
  programs,
  routines,
  setLogs,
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
const { seedTraining } = await import('./seed');
const { EXERCISE_SEEDS } = await import('./exercises.seed');
const { enrollInProgram } = await import('./enroll');
const { PROGRAM_SEEDS } = await import('./programs');
const { deleteRoutine } = await import('./authoring.repo');
const { getProgramTree } = await import('./programs.repo');
const { validateProgramForStart } = await import('./schedule');

const wipe = () => {
  for (const table of [
    weekConfigs,
    workoutDayExercises,
    workoutDays,
    routines,
    programs,
    setLogs,
    workoutLogs,
    userPrograms,
    exercises,
    users,
  ]) {
    db.delete(table).run();
  }
  db.run(sql`DELETE FROM app_meta`);
};

/** Every exercise v22 brought, and the ones among them logged per side. */
const V22_EXERCISES = [
  'smith-machine-shoulder-press',
  'single-arm-dumbbell-shoulder-press',
  'smith-machine-incline-press',
  'machine-incline-press',
  'incline-push-up',
  'cable-rear-delt-fly',
  'cable-face-pull',
  'single-arm-cable-row',
  'inverted-row',
  'single-arm-lat-pulldown',
  'single-leg-press',
  'machine-hip-thrust',
  'smith-machine-hip-thrust',
  'single-leg-hip-thrust',
  'glute-bridge',
  'seated-leg-curl',
  'single-leg-extension',
  'calf-press',
  'concentration-curl',
  'dumbbell-preacher-curl',
  'bayesian-cable-curl',
  'band-curl',
  'single-arm-dumbbell-overhead-extension',
  'single-arm-cable-overhead-extension',
  'rope-pushdown',
  'single-arm-cable-pushdown',
  'band-pushdown',
];
const V22_UNILATERAL = [
  'single-arm-dumbbell-shoulder-press',
  'single-arm-cable-row',
  'single-arm-lat-pulldown',
  'single-leg-press',
  'single-leg-hip-thrust',
  'single-leg-extension',
  'concentration-curl',
  'dumbbell-preacher-curl',
  'bayesian-cable-curl',
  'single-arm-dumbbell-overhead-extension',
  'single-arm-cable-overhead-extension',
  'single-arm-cable-pushdown',
];
/** The two glute movements v23 brought. */
const V23_EXERCISES = ['hip-abduction-machine', 'cable-glute-kickback'];
const V23_UNILATERAL = ['cable-glute-kickback'];
/** The pre-v4 catalog's ids v4 retired: on an old install each may be a lifter's own row. */
const PRE_V4_RETIRED = [
  'chest-dip',
  'front-squat',
  'face-pull',
  'arnold-press',
  'plank',
  'hanging-leg-raise',
  'russian-twist',
  'rowing-machine',
  'stationary-bike',
];

describe('seedTraining v4', () => {
  beforeEach(wipe);

  // AAA per case; the suite runs the real migration SQL via sql.js.
  it('seeds the course catalog and every preset on a fresh install', async () => {
    await seedTraining();

    const all = db.select().from(exercises).all();
    expect(all).toHaveLength(EXERCISE_SEEDS.length);
    expect(all.every((e) => !e.isCustom && e.userId === null)).toBe(true);

    const templates = db.select().from(programs).where(isNull(programs.userProgramId)).all();
    expect(templates.map((p) => p.id).sort()).toEqual([
      'metri-foundations',
      'metri-foundations-lower',
      'metri-foundations-upper',
      'metri-home-3',
      'metri-home-4',
      'metri-home-5',
      'metri-progression',
    ]);

    // Foundations: 3 phases; phase 1 = 3 days × 10 slots × 4 weeks each.
    const f1Days = db
      .select()
      .from(workoutDays)
      .where(like(workoutDays.routineId, 'metri-foundations-r1%'))
      .all();
    expect(f1Days).toHaveLength(3);
    const f1Slots = db
      .select()
      .from(workoutDayExercises)
      .where(eq(workoutDayExercises.workoutDayId, f1Days[0].id))
      .all();
    expect(f1Slots).toHaveLength(10);
    const cfg = db
      .select()
      .from(weekConfigs)
      .where(eq(weekConfigs.workoutDayExerciseId, f1Slots[0].id))
      .all();
    expect(cfg).toHaveLength(4);
    // PB1 rule: everything to failure, no RIR.
    expect(cfg.every((c) => c.toFailure && c.rirMin === null && c.rirMax === null)).toBe(true);

    // Foundations phase 3: three fixed sessions a week as two 2-week routines.
    const fRoutines = db
      .select()
      .from(routines)
      .where(and(eq(routines.programId, 'metri-foundations'), isNull(routines.userProgramId)))
      .all()
      .sort((a, b) => a.orderIndex - b.orderIndex);
    expect(fRoutines.map((r) => [r.id, r.durationWeeks])).toEqual([
      ['metri-foundations-r1', 4],
      ['metri-foundations-r2', 4],
      ['metri-foundations-r3w1', 1],
      ['metri-foundations-r3w2', 1],
      ['metri-foundations-r3w3', 1],
      ['metri-foundations-r3w4', 1],
    ]);
    for (const r of fRoutines.slice(2)) {
      const days = db.select().from(workoutDays).where(eq(workoutDays.routineId, r.id)).all();
      expect(days).toHaveLength(3);
      for (const d of days) {
        const slots = db
          .select()
          .from(workoutDayExercises)
          .where(eq(workoutDayExercises.workoutDayId, d.id))
          .all();
        for (const sl of slots) {
          const weeks = db
            .select()
            .from(weekConfigs)
            .where(eq(weekConfigs.workoutDayExerciseId, sl.id))
            .all();
          // One prescription per week the routine runs, never the 4 of a full phase.
          expect(weeks).toHaveLength(r.durationWeeks);
        }
      }
    }

    // Progression: 3 phases × 4 caras; RIR ladder present in week 1.
    const pRoutines = db
      .select()
      .from(routines)
      .where(eq(routines.programId, 'metri-progression'))
      .all();
    expect(pRoutines).toHaveLength(3);
    // v13: every Progression block tests maxes in its last week; Foundations only at the very end.
    expect(pRoutines.every((r) => r.rmTestWeek === 4)).toBe(true);
    expect(fRoutines.map((r) => r.rmTestWeek)).toEqual([null, null, null, null, null, 1]);
    const pDays = db
      .select()
      .from(workoutDays)
      .where(eq(workoutDays.routineId, pRoutines[0].id))
      .all();
    expect(pDays).toHaveLength(4);
  });

  it('v9 marks the per-side movements unilateral and nothing else', async () => {
    await seedTraining();

    const flagged = db
      .select({ id: exercises.id })
      .from(exercises)
      .where(eq(exercises.unilateral, true))
      .all()
      .map((r) => r.id)
      .sort();
    expect(flagged).toEqual(
      [
        'bulgarian-split-squat',
        'cable-kickback',
        'cable-lateral-raise',
        'dumbbell-kickback',
        'dumbbell-row',
        'front-foot-elevated-split-squat',
        'reverse-lunge',
        'single-leg-calf-raise',
        'single-leg-romanian-deadlift',
        'split-squat',
        'standing-leg-curl',
        'step-up',
        'walking-lunge',
        // v22's one-side variants.
        ...V22_UNILATERAL,
        ...V23_UNILATERAL,
      ].sort(),
    );
  });

  it('v9 re-seed flips the flag on an install that already had the row', async () => {
    db.insert(exercises)
      .values({ id: 'dumbbell-row', name: 'Row', category: 'back', isCustom: false })
      .run();
    db.run(sql`INSERT INTO app_meta (key, value) VALUES ('training_seed_version', '8')`);

    await seedTraining();

    const [row] = db.select().from(exercises).where(eq(exercises.id, 'dumbbell-row')).all();
    expect(row.unilateral).toBe(true);
  });

  it('v21 carries the muscle re-read onto an install’s built-in rows, never a custom one', async () => {
    // Arrange: a v20 install with the old hack squat and a lifter's own squat.
    const stale = new Date(1_000);
    db.insert(users).values({ id: 'u-1', email: null, authKind: 'local', displayName: 'R' }).run();
    db.insert(exercises)
      .values({
        id: 'hack-squat',
        name: 'Hack Squat',
        category: 'legs',
        primaryMuscles: ['quads'],
        secondaryMuscles: ['glutes'],
        isCustom: false,
      })
      .run();
    db.insert(exercises)
      .values({
        id: 'custom-squat',
        name: 'My Squat',
        category: 'legs',
        primaryMuscles: ['quads'],
        secondaryMuscles: ['glutes'],
        isCustom: true,
        userId: 'u-1',
        updatedAt: stale,
      })
      .run();
    db.run(sql`INSERT INTO app_meta (key, value) VALUES ('training_seed_version', '20')`);

    await seedTraining();

    const read = (id: string) => db.select().from(exercises).where(eq(exercises.id, id)).all()[0];
    expect(read('hack-squat').secondaryMuscles).toEqual(['glutes', 'adductors']);
    expect(read('custom-squat')).toMatchObject({
      secondaryMuscles: ['glutes'],
      isCustom: true,
      userId: 'u-1',
    });
    expect(read('custom-squat').updatedAt?.getTime()).toBe(stale.getTime());
  });

  it('is idempotent per version flag', async () => {
    await seedTraining();
    await seedTraining();
    expect(db.select().from(exercises).all()).toHaveLength(EXERCISE_SEEDS.length);
  });

  it('demotes referenced legacy built-ins to the referencing user and deletes the rest', async () => {
    // Arrange: a pre-v4 world — legacy seeds, one referenced by a logged set.
    db.insert(users).values({ id: 'u-1', email: null, authKind: 'local', displayName: 'R' }).run();
    db.insert(exercises)
      .values({ id: 'face-pull', name: 'Face Pull', category: 'back', isCustom: false })
      .run();
    db.insert(exercises)
      .values({ id: 'russian-twist', name: 'Russian Twist', category: 'core', isCustom: false })
      .run();
    db.insert(workoutLogs)
      .values({
        id: 'log-1',
        userId: 'u-1',
        userProgramId: 'up-x',
        workoutDayId: 'day-x',
        weekNumber: 1,
        status: 'completed',
        startedAt: new Date(),
      })
      .run();
    db.insert(setLogs)
      .values({
        id: 'set-1',
        workoutLogId: 'log-1',
        exerciseId: 'face-pull',
        setNumber: 1,
        weightKg: 0,
        reps: 8,
      })
      .run();

    // Act
    await seedTraining();

    // Assert: referenced → demoted custom owned by u-1; unreferenced → gone.
    const [facePull] = db.select().from(exercises).where(eq(exercises.id, 'face-pull')).all();
    expect(facePull?.isCustom).toBe(true);
    expect(facePull?.userId).toBe('u-1');
    const twist = db.select().from(exercises).where(eq(exercises.id, 'russian-twist')).all();
    expect(twist).toHaveLength(0);
    // History untouched.
    const [set] = db.select().from(setLogs).where(eq(setLogs.id, 'set-1')).all();
    expect(set?.exerciseId).toBe('face-pull');
  });

  it('week-4 intensification carries the RIR-0 top set + back-offs', async () => {
    await seedTraining();
    // Phase 3 deadlift week 4 must be the top-set + back-off ladder.
    const [slot] = db
      .select()
      .from(workoutDayExercises)
      .innerJoin(workoutDays, eq(workoutDays.id, workoutDayExercises.workoutDayId))
      .where(
        and(
          eq(workoutDayExercises.exerciseId, 'deadlift'),
          like(workoutDays.routineId, 'metri-progression-p3%'),
        ),
      )
      .all();
    expect(slot).toBeTruthy();
    const [w4] = db
      .select()
      .from(weekConfigs)
      .where(
        and(
          eq(weekConfigs.workoutDayExerciseId, slot.workout_day_exercises.id),
          eq(weekConfigs.weekNumber, 4),
        ),
      )
      .all();
    expect(w4?.setGroups?.length).toBe(2);
    expect(w4?.setGroups?.[0]).toMatchObject({ sets: 1, rirMin: 0, rirMax: 0 });
  });

  it('v7 re-seed swaps Foundations onto the new exercises without leaving stale slots', async () => {
    // Arrange: a v6 install whose phase-1 template still has the floor crunch slot.
    await seedTraining();
    const day = 'metri-foundations-r1-d1';
    const staleId = `${day}-2-crunch`;
    db.insert(workoutDayExercises)
      .values({ id: staleId, workoutDayId: day, exerciseId: 'crunch', orderIndex: 2 })
      .run();
    db.insert(weekConfigs)
      .values({
        id: `${staleId}-w1`,
        workoutDayExerciseId: staleId,
        weekNumber: 1,
        sets: 2,
        reps: 20,
      })
      .run();
    db.run(sql`UPDATE app_meta SET value = '6' WHERE key = 'training_seed_version'`);

    // Act
    await seedTraining();

    // Assert
    const slots = db
      .select()
      .from(workoutDayExercises)
      .where(eq(workoutDayExercises.workoutDayId, day))
      .all();
    const ids = slots.map((sl) => sl.exerciseId);
    expect(slots).toHaveLength(10);
    expect(ids).toContain('cable-crunch');
    expect(ids).toContain('standing-leg-curl');
    expect(ids).toContain('seated-barbell-press');
    // v14: PB1's "press francés" is the lying two-dumbbell press.
    expect(ids).toContain('skullcrusher');
    expect(ids).not.toContain('french-press');
    expect(ids).not.toContain('crunch');
    expect(ids).not.toContain('overhead-press');
    expect(
      db.select().from(weekConfigs).where(eq(weekConfigs.workoutDayExerciseId, staleId)).all(),
    ).toHaveLength(0);
    // v11: the "O similar" cue is gone from the template (the swap arrows say it).
    const curl = slots.find((sl) => sl.exerciseId === 'standing-leg-curl');
    expect(curl?.badges ?? null).toBeNull();
    // v17: the grip is the exercise, not a cue on it.
    const pulldown = slots.find((sl) => sl.exerciseId === 'supinated-lat-pulldown');
    expect(pulldown?.badges ?? null).toBeNull();
  });

  it('v8 re-seed refreshes template week configs and never touches an enrolled copy', async () => {
    // Arrange: a v7 install enrolled in Foundations, mid-session, whose template
    // still carries an outdated prescription.
    await seedTraining();
    const tplDays = db
      .select({ id: workoutDays.id })
      .from(workoutDays)
      .where(
        and(like(workoutDays.routineId, 'metri-foundations%'), isNull(workoutDays.userProgramId)),
      )
      .all();
    const enrollment = enrollInProgram(
      'u-1',
      'metri-foundations',
      tplDays.map((d) => ({ dayId: d.id, weekday: 2 })),
    );
    const [tplSlot] = db
      .select()
      .from(workoutDayExercises)
      .where(
        and(
          eq(workoutDayExercises.workoutDayId, 'metri-foundations-r1-d1'),
          isNull(workoutDayExercises.userProgramId),
        ),
      )
      .all();
    const tplConfigId = `${tplSlot.id}-w1`;
    const [seeded] = db.select().from(weekConfigs).where(eq(weekConfigs.id, tplConfigId)).all();
    db.update(weekConfigs)
      .set({ sets: 99, restSeconds: 5 })
      .where(eq(weekConfigs.id, tplConfigId))
      .run();
    const [copyDay] = db
      .select()
      .from(workoutDays)
      .where(eq(workoutDays.userProgramId, enrollment.id))
      .all();
    db.insert(workoutLogs)
      .values({
        id: 'live',
        userId: 'u-1',
        userProgramId: enrollment.id,
        workoutDayId: copyDay.id,
        weekNumber: 1,
        status: 'in_progress',
        plannedSnapshot: [],
      })
      .run();
    const enrolled = () => ({
      slots: db
        .select()
        .from(workoutDayExercises)
        .where(eq(workoutDayExercises.userProgramId, enrollment.id))
        .all(),
      configs: db
        .select()
        .from(weekConfigs)
        .where(eq(weekConfigs.userProgramId, enrollment.id))
        .all(),
      log: db.select().from(workoutLogs).where(eq(workoutLogs.id, 'live')).all(),
    });
    const before = enrolled();
    expect(before.configs.length).toBeGreaterThan(0);
    db.run(sql`UPDATE app_meta SET value = '7' WHERE key = 'training_seed_version'`);

    // Act
    await seedTraining();

    // Assert
    const [refreshed] = db.select().from(weekConfigs).where(eq(weekConfigs.id, tplConfigId)).all();
    expect(refreshed.sets).toBe(seeded.sets);
    expect(refreshed.restSeconds).toBe(seeded.restSeconds);
    expect(enrolled()).toEqual(before);
  });

  it('v15 moves an enrolled Foundations phase 1 onto the lying French press', async () => {
    // Arrange: a copy enrolled before v14, whose phase 1 planned the seated press.
    await seedTraining();
    const tplDays = db
      .select({ id: workoutDays.id })
      .from(workoutDays)
      .where(
        and(like(workoutDays.routineId, 'metri-foundations%'), isNull(workoutDays.userProgramId)),
      )
      .all();
    const enrollment = enrollInProgram(
      'u-1',
      'metri-foundations',
      tplDays.map((d) => ({ dayId: d.id, weekday: 2 })),
    );
    const enrolledPress = () =>
      db
        .select()
        .from(workoutDayExercises)
        .where(
          and(
            eq(workoutDayExercises.userProgramId, enrollment.id),
            inArray(workoutDayExercises.exerciseId, ['skullcrusher', 'overhead-tricep-extension']),
          ),
        )
        .all();
    const [chosen, ...old] = enrolledPress();
    expect(old.length).toBeGreaterThan(0);
    for (const slot of old)
      db.update(workoutDayExercises)
        .set({ exerciseId: 'overhead-tricep-extension', alternativeExerciseIds: null })
        .where(eq(workoutDayExercises.id, slot.id))
        .run();
    // One the lifter swapped to the seated press on purpose (the lying one is its alternative).
    db.update(workoutDayExercises)
      .set({ exerciseId: 'overhead-tricep-extension', alternativeExerciseIds: ['skullcrusher'] })
      .where(eq(workoutDayExercises.id, chosen.id))
      .run();
    db.run(sql`UPDATE app_meta SET value = '14' WHERE key = 'training_seed_version'`);

    // Act
    await seedTraining();

    // Assert
    const after = new Map(enrolledPress().map((s) => [s.id, s]));
    for (const slot of old)
      expect(after.get(slot.id)).toMatchObject({
        exerciseId: 'skullcrusher',
        alternativeExerciseIds: ['overhead-tricep-extension'],
      });
    expect(after.get(chosen.id)).toMatchObject({ exerciseId: 'overhead-tricep-extension' });
  });

  /** An enrolled Foundations copy, as an install of seed v16 left it. */
  const enrollFoundations = async () => {
    await seedTraining();
    const tplDays = db
      .select({ id: workoutDays.id })
      .from(workoutDays)
      .where(
        and(like(workoutDays.routineId, 'metri-foundations%'), isNull(workoutDays.userProgramId)),
      )
      .all();
    return enrollInProgram(
      'u-1',
      'metri-foundations',
      tplDays.map((d) => ({ dayId: d.id, weekday: 2 })),
    );
  };
  const enrolledDay = (userProgramId: string, routineOrder: number, dayOrder: number) =>
    db
      .select({ id: workoutDays.id })
      .from(workoutDays)
      .innerJoin(routines, eq(routines.id, workoutDays.routineId))
      .where(
        and(
          eq(workoutDays.userProgramId, userProgramId),
          eq(routines.orderIndex, routineOrder),
          eq(workoutDays.orderIndex, dayOrder),
        ),
      )
      .all()[0];
  const slotsOf = (dayId: string) =>
    db
      .select()
      .from(workoutDayExercises)
      .where(eq(workoutDayExercises.workoutDayId, dayId))
      .all()
      .sort((a, b) => a.orderIndex - b.orderIndex);
  const backTo = (version: string) =>
    db.run(sql`UPDATE app_meta SET value = ${version} WHERE key = 'training_seed_version'`);

  it('v17 gives an enrolled Side B the decline sit-up and the cable crunch, not one exercise twice', async () => {
    // Arrange: the older seed planned the floor crunch on both abdominal rows.
    const enrollment = await enrollFoundations();
    const sideB = enrolledDay(enrollment.id, 2, 2);
    for (const slot of slotsOf(sideB.id).slice(0, 2))
      db.update(workoutDayExercises)
        .set({ exerciseId: 'crunch' })
        .where(eq(workoutDayExercises.id, slot.id))
        .run();
    backTo('16');

    // Act
    await seedTraining();

    // Assert
    expect(
      slotsOf(sideB.id)
        .map((s) => s.exerciseId)
        .slice(0, 2),
    ).toEqual(['decline-sit-up', 'cable-crunch']);
  });

  it('v17 moves a grip cue onto its exercise, history included, when one pulldown proves it', async () => {
    // Arrange: an older copy (pulldown + supinated cue) and a session logged on it.
    const enrollment = await enrollFoundations();
    const sideA = enrolledDay(enrollment.id, 2, 1);
    const pull = slotsOf(sideA.id).find((s) => s.exerciseId === 'supinated-lat-pulldown')!;
    db.update(workoutDayExercises)
      .set({ exerciseId: 'lat-pulldown', badges: ['Agarre supino'] })
      .where(eq(workoutDayExercises.id, pull.id))
      .run();
    const snapshot = [
      {
        slotId: pull.id,
        exerciseId: 'lat-pulldown',
        name: 'Jalones en polea',
        setGroups: [{ sets: 2, reps: 8 }],
        restSeconds: 120,
        badges: ['Agarre supino'],
        alternativeExerciseIds: [],
      },
    ];
    db.insert(workoutLogs)
      .values({
        id: 'log-1',
        userId: 'u-1',
        userProgramId: enrollment.id,
        workoutDayId: sideA.id,
        weekNumber: 1,
        status: 'completed',
        plannedSnapshot: snapshot,
      })
      .run();
    db.insert(setLogs)
      .values({
        id: 'set-1',
        workoutLogId: 'log-1',
        exerciseId: 'lat-pulldown',
        setNumber: 1,
        weightKg: 60,
        reps: 8,
      })
      .run();
    db.insert(exerciseSettings)
      .values({
        id: 'set-up',
        userId: 'u-1',
        exerciseId: 'lat-pulldown',
        load: { kind: 'machine', baseKg: 5, incrementKg: 5, steps: 11 },
      })
      .run();
    backTo('16');

    // Act
    await seedTraining();

    // Assert
    const slot = db
      .select()
      .from(workoutDayExercises)
      .where(eq(workoutDayExercises.id, pull.id))
      .all()[0];
    expect(slot).toMatchObject({ exerciseId: 'supinated-lat-pulldown', badges: null });
    expect(db.select().from(setLogs).where(eq(setLogs.id, 'set-1')).all()[0].exerciseId).toBe(
      'supinated-lat-pulldown',
    );
    const [log] = db.select().from(workoutLogs).where(eq(workoutLogs.id, 'log-1')).all();
    expect(log.plannedSnapshot?.[0]).toMatchObject({
      exerciseId: 'supinated-lat-pulldown',
      badges: [],
    });
    const moved = db
      .select()
      .from(exerciseSettings)
      .where(eq(exerciseSettings.exerciseId, 'supinated-lat-pulldown'))
      .all();
    expect(moved[0]?.load).toMatchObject({ kind: 'machine', incrementKg: 5 });
  });

  it('v17 leaves the history of a pulldown its plan still trains as a pulldown', async () => {
    // A custom program's pulldown with a supinated cue: no fix moves its slot.
    await seedTraining();
    db.insert(workoutDayExercises)
      .values({
        id: 'custom-slot',
        workoutDayId: 'custom-day',
        exerciseId: 'lat-pulldown',
        orderIndex: 1,
      })
      .run();
    db.insert(workoutLogs)
      .values({
        id: 'log-custom',
        userId: 'u-1',
        userProgramId: 'custom-up',
        workoutDayId: 'custom-day',
        weekNumber: 1,
        status: 'completed',
        plannedSnapshot: [
          {
            slotId: 'custom-slot',
            exerciseId: 'lat-pulldown',
            name: 'Lat Pulldown',
            setGroups: [{ sets: 1, reps: 8 }],
            restSeconds: 120,
            badges: ['Agarre supino'],
            alternativeExerciseIds: [],
          },
        ],
      })
      .run();
    db.insert(setLogs)
      .values({
        id: 'set-c',
        workoutLogId: 'log-custom',
        exerciseId: 'lat-pulldown',
        setNumber: 1,
        weightKg: 50,
        reps: 8,
      })
      .run();
    backTo('16');

    await seedTraining();

    expect(db.select().from(setLogs).where(eq(setLogs.id, 'set-c')).all()[0].exerciseId).toBe(
      'lat-pulldown',
    );
  });

  it('v17 rests the old 90 s rows at 2 minutes on an enrolled copy', async () => {
    const enrollment = await enrollFoundations();
    const day = enrolledDay(enrollment.id, 1, 1);
    const [first] = slotsOf(day.id);
    db.update(workoutDayExercises)
      .set({ defaultRestSeconds: 90 })
      .where(eq(workoutDayExercises.id, first.id))
      .run();
    db.update(weekConfigs)
      .set({ restSeconds: 90 })
      .where(eq(weekConfigs.workoutDayExerciseId, first.id))
      .run();
    backTo('16');

    await seedTraining();

    expect(slotsOf(day.id)[0].defaultRestSeconds).toBe(120);
    const weeks = db
      .select()
      .from(weekConfigs)
      .where(eq(weekConfigs.workoutDayExerciseId, first.id))
      .all();
    expect(weeks.every((w) => w.restSeconds === 120)).toBe(true);
  });

  it('v18 drops the pronated cue from the pulldown and re-runs none of v17', async () => {
    // Arrange: a v17 install — the cue on the template's Side C pulldown and on
    // the enrolled copy — where the lifter has since chosen a 90 s rest and swapped
    // a phase 3 machine fly back to dumbbells (what v17's own fixes would undo).
    const enrollment = await enrollFoundations();
    const templatePull = db
      .select()
      .from(workoutDayExercises)
      .where(
        and(
          eq(workoutDayExercises.workoutDayId, 'metri-foundations-r2-c'),
          eq(workoutDayExercises.exerciseId, 'lat-pulldown'),
        ),
      )
      .all();
    expect(templatePull).toHaveLength(1);
    const pull = slotsOf(enrolledDay(enrollment.id, 2, 3).id).find(
      (s) => s.exerciseId === 'lat-pulldown',
    )!;
    for (const id of [templatePull[0].id, pull.id])
      db.update(workoutDayExercises)
        .set({ badges: ['Agarre prono'] })
        .where(eq(workoutDayExercises.id, id))
        .run();
    const [rested] = slotsOf(enrolledDay(enrollment.id, 1, 1).id);
    db.update(workoutDayExercises)
      .set({ defaultRestSeconds: 90 })
      .where(eq(workoutDayExercises.id, rested.id))
      .run();
    const [fly] = db
      .select({ slot: workoutDayExercises })
      .from(workoutDayExercises)
      .innerJoin(workoutDays, eq(workoutDays.id, workoutDayExercises.workoutDayId))
      .innerJoin(routines, eq(routines.id, workoutDays.routineId))
      .where(
        and(
          eq(workoutDayExercises.userProgramId, enrollment.id),
          eq(routines.orderIndex, 3),
          eq(workoutDayExercises.exerciseId, 'machine-fly'),
        ),
      )
      .all();
    db.update(workoutDayExercises)
      .set({ exerciseId: 'dumbbell-fly' })
      .where(eq(workoutDayExercises.id, fly.slot.id))
      .run();
    backTo('17');

    // Act
    await seedTraining();

    // Assert
    const slot = (id: string) =>
      db.select().from(workoutDayExercises).where(eq(workoutDayExercises.id, id)).all()[0];
    expect(slot(templatePull[0].id).badges).toBeNull();
    expect(slot(pull.id)).toMatchObject({ exerciseId: 'lat-pulldown', badges: null });
    expect(slot(rested.id).defaultRestSeconds).toBe(90);
    expect(slot(fly.slot.id).exerciseId).toBe('dumbbell-fly');
  });

  it('a later bump never runs v18 again: a cue the lifter put back since stays', async () => {
    // Arrange: a v18 install whose lifter has since written the cue on the pulldown again.
    const enrollment = await enrollFoundations();
    const pull = slotsOf(enrolledDay(enrollment.id, 2, 3).id).find(
      (s) => s.exerciseId === 'lat-pulldown',
    )!;
    db.update(workoutDayExercises)
      .set({ badges: ['Agarre prono'] })
      .where(eq(workoutDayExercises.id, pull.id))
      .run();
    backTo('18');

    // Act
    await seedTraining();

    // Assert
    const [after] = db
      .select()
      .from(workoutDayExercises)
      .where(eq(workoutDayExercises.id, pull.id))
      .all();
    expect(after).toMatchObject({ exerciseId: 'lat-pulldown', badges: ['Agarre prono'] });
  });

  /** Replace an enrollment's phase 3 with the old shape: two 2-week routines, days on Wed/Fri/Mon. */
  const oldPhase3 = (userProgramId: string) => {
    const phase3 = db
      .select()
      .from(routines)
      .where(and(eq(routines.userProgramId, userProgramId), gte(routines.orderIndex, 3)))
      .all();
    for (const r of phase3) deleteRoutine(r.id);
    for (const [order, name] of [
      [3, 'Fase 3 — Semanas 1–2 (A·B·A)'],
      [4, 'Fase 3 — Semanas 3–4 (B·A·B)'],
    ] as const) {
      const id = `old-r${order}`;
      db.insert(routines)
        .values({
          id,
          programId: 'metri-foundations',
          name,
          orderIndex: order,
          durationWeeks: 2,
          userProgramId,
        })
        .run();
      [4, 6, 2].forEach((weekday, i) =>
        db
          .insert(workoutDays)
          .values({
            id: `${id}-d${i + 1}`,
            routineId: id,
            name: '',
            orderIndex: i + 1,
            weekday,
            startMinute: 420,
            userProgramId,
          })
          .run(),
      );
    }
  };
  const phase3Of = (userProgramId: string) =>
    db
      .select()
      .from(routines)
      .where(and(eq(routines.userProgramId, userProgramId), gte(routines.orderIndex, 3)))
      .all()
      .sort((a, b) => a.orderIndex - b.orderIndex);

  it('v17 swaps a never-reached phase 3 for the week-by-week one, on the same weekdays', async () => {
    // Arrange
    const enrollment = await enrollFoundations();
    oldPhase3(enrollment.id);
    backTo('16');

    // Act
    await seedTraining();

    // Assert
    const after = phase3Of(enrollment.id);
    expect(after.map((r) => [r.orderIndex, r.durationWeeks, r.name])).toEqual([
      [3, 1, 'Fase 3 — Semana 1 (A·B·A)'],
      [4, 1, 'Fase 3 — Semana 2 (B·A·B)'],
      [5, 1, 'Fase 3 — Semana 3 (A·B·A)'],
      [6, 1, 'Fase 3 — Semana 4 (B·A·B)'],
    ]);
    const days = db
      .select()
      .from(workoutDays)
      .where(eq(workoutDays.routineId, after[1].id))
      .all()
      .sort((a, b) => a.orderIndex - b.orderIndex);
    expect(days.map((d) => d.weekday)).toEqual([4, 6, 2]);
    expect(db.select().from(routines).where(eq(routines.id, 'old-r3')).all()).toHaveLength(0);
    // Ids derive from the enrollment and the template: two synced devices write the same rows.
    expect(after.every((r) => r.id.startsWith(`${enrollment.id}:metri-foundations-r3w`))).toBe(
      true,
    );
  });

  it('v17 leaves a phase 3 the lifter already trained', async () => {
    const enrollment = await enrollFoundations();
    oldPhase3(enrollment.id);
    db.insert(workoutLogs)
      .values({
        id: 'log-p3',
        userId: 'u-1',
        userProgramId: enrollment.id,
        workoutDayId: 'old-r3-d1',
        weekNumber: 1,
        status: 'completed',
        plannedSnapshot: [],
      })
      .run();
    backTo('16');

    await seedTraining();

    expect(phase3Of(enrollment.id).map((r) => r.id)).toEqual(['old-r3', 'old-r4']);
  });

  it('no preset plans the same exercise twice in a split', () => {
    const repeats = PROGRAM_SEEDS.flatMap((program) =>
      program.routines.flatMap((routine) =>
        routine.days.flatMap((day) =>
          day.exercises.filter(
            (slot, i) => day.exercises.findIndex((s) => s.exerciseId === slot.exerciseId) !== i,
          ),
        ),
      ),
    );
    expect(repeats).toEqual([]);
  });

  const HOME_IDS = ['metri-home-3', 'metri-home-4', 'metri-home-5'];

  it('v19 seeds Metri Home: three 4-week phases, the splits and slots of the plan', async () => {
    await seedTraining();

    const slotsPerSplit: Record<string, number[]> = {
      'metri-home-3': [7, 8, 8],
      'metri-home-4': [7, 7, 7, 6],
      'metri-home-5': [6, 6, 6, 6, 6],
    };
    for (const id of HOME_IDS) {
      const phases = db
        .select()
        .from(routines)
        .where(and(eq(routines.programId, id), isNull(routines.userProgramId)))
        .all()
        .sort((a, b) => a.orderIndex - b.orderIndex);
      expect(phases.map((r) => [r.id, r.durationWeeks, r.rmTestWeek])).toEqual(
        ['p1', 'p2', 'p3'].map((slug) => [`${id}-${slug}`, 4, 4]),
      );
      for (const phase of phases) {
        const days = db
          .select()
          .from(workoutDays)
          .where(eq(workoutDays.routineId, phase.id))
          .all()
          .sort((a, b) => a.orderIndex - b.orderIndex);
        expect(days.map((d) => slotsOf(d.id).length)).toEqual(slotsPerSplit[id]);
        for (const slot of days.flatMap((d) => slotsOf(d.id))) {
          const weeks = db
            .select()
            .from(weekConfigs)
            .where(eq(weekConfigs.workoutDayExerciseId, slot.id))
            .all();
          expect(weeks).toHaveLength(4);
        }
      }
      // The start flow takes each of them as it ships.
      expect(validateProgramForStart(getProgramTree(id, null))).toEqual([]);
    }

    // The 5-day main lift's week 4: ONE top set to failure (the rep test), the rest backing off.
    const [rampWeek4] = db
      .select()
      .from(weekConfigs)
      .where(eq(weekConfigs.id, 'metri-home-5-p1-b-1-dumbbell-bench-press-w4'))
      .all();
    expect(rampWeek4.setGroups).toEqual([
      { sets: 1, reps: 6, repsMax: 10, toFailure: true },
      { sets: 3, reps: 6, repsMax: 10, rirMin: 3, rirMax: 4 },
    ]);
  });

  // Owner's call, 2026-12-01: the 3- and 4-day plans are the beginner versions.
  it('v20 takes an install’s 3- and 4-day home templates to failure and leaves the 5-day ramp', async () => {
    // Arrange: a v19 install, whose 3- and 4-day main lifts ramped by RIR.
    await seedTraining();
    const v19Ramp = {
      toFailure: false,
      rirMin: 3,
      rirMax: 4,
      setGroups: [{ sets: 1, reps: 6, repsMax: 10, toFailure: true }],
    };
    db.update(weekConfigs)
      .set(v19Ramp)
      .where(
        inArray(weekConfigs.id, [
          'metri-home-3-p1-a-2-dumbbell-bench-press-w1',
          'metri-home-4-p1-a-1-dumbbell-bench-press-w4',
        ]),
      )
      .run();
    backTo('19');

    // Act
    await seedTraining();

    // Assert
    const week = (id: string) => db.select().from(weekConfigs).where(eq(weekConfigs.id, id)).get();
    expect(week('metri-home-3-p1-a-2-dumbbell-bench-press-w1')).toMatchObject({
      sets: 4,
      reps: 6,
      repsMax: 10,
      toFailure: true,
      rirMin: null,
      rirMax: null,
      setGroups: null,
    });
    expect(week('metri-home-4-p1-a-1-dumbbell-bench-press-w4')).toMatchObject({
      sets: 3,
      toFailure: true,
      rirMin: null,
      rirMax: null,
      setGroups: null,
    });
    expect(week('metri-home-5-p1-b-1-dumbbell-bench-press-w1')).toMatchObject({
      toFailure: false,
      rirMin: 3,
      rirMax: 4,
    });
  });

  // Every exercise v19 brought; `push-up` is a pre-v4 id an install may hold demoted.
  const HOME_EXERCISES = [
    'push-up',
    'deficit-push-up',
    'decline-push-up',
    'close-grip-push-up',
    'dumbbell-floor-press',
    'chin-up',
    'negative-pull-up',
    'band-assisted-pull-up',
    'band-lat-pulldown',
    'band-row',
    'band-face-pull',
    'band-pull-apart',
    'split-squat',
    'front-foot-elevated-split-squat',
    'step-up',
    'single-leg-romanian-deadlift',
    'nordic-hamstring-curl',
    'sliding-leg-curl',
    'sissy-squat',
    'kettlebell-swing',
    'kettlebell-goblet-squat',
    'hanging-knee-raise',
  ];

  it('v19 adds Metri Home to a v18 install and leaves an enrolled Progression copy alone', async () => {
    // Arrange: a v18 install running Progression, with no home preset, no home
    // exercise, and the push-up v4 demoted to the lifter's own exercise.
    await seedTraining();
    const tplDays = db
      .select({ id: workoutDays.id })
      .from(workoutDays)
      .where(
        and(like(workoutDays.routineId, 'metri-progression%'), isNull(workoutDays.userProgramId)),
      )
      .all();
    const enrollment = enrollInProgram(
      'u-1',
      'metri-progression',
      tplDays.map((d) => ({ dayId: d.id, weekday: 2 })),
    );
    db.delete(weekConfigs).where(like(weekConfigs.id, 'metri-home-%')).run();
    db.delete(workoutDayExercises).where(like(workoutDayExercises.id, 'metri-home-%')).run();
    db.delete(workoutDays).where(like(workoutDays.id, 'metri-home-%')).run();
    db.delete(routines).where(like(routines.id, 'metri-home-%')).run();
    db.delete(programs).where(like(programs.id, 'metri-home-%')).run();
    db.delete(exercises)
      .where(
        inArray(
          exercises.id,
          HOME_EXERCISES.filter((id) => id !== 'push-up'),
        ),
      )
      .run();
    db.update(exercises)
      .set({ isCustom: true, userId: 'u-1', name: 'Pushups' })
      .where(eq(exercises.id, 'push-up'))
      .run();
    const enrolledCopy = () => ({
      routines: db.select().from(routines).where(eq(routines.userProgramId, enrollment.id)).all(),
      days: db.select().from(workoutDays).where(eq(workoutDays.userProgramId, enrollment.id)).all(),
      slots: db
        .select()
        .from(workoutDayExercises)
        .where(eq(workoutDayExercises.userProgramId, enrollment.id))
        .all(),
      weeks: db
        .select()
        .from(weekConfigs)
        .where(eq(weekConfigs.userProgramId, enrollment.id))
        .all(),
    });
    const before = enrolledCopy();
    expect(before.slots.length).toBeGreaterThan(0);
    backTo('18');

    // Act
    await seedTraining();

    // Assert
    const templates = db
      .select({ id: programs.id })
      .from(programs)
      .where(isNull(programs.userProgramId))
      .all()
      .map((p) => p.id);
    expect(templates).toEqual(expect.arrayContaining(HOME_IDS));
    const seeded = db.select().from(exercises).where(inArray(exercises.id, HOME_EXERCISES)).all();
    expect(seeded).toHaveLength(HOME_EXERCISES.length);
    expect(seeded.every((e) => !e.isCustom && e.userId === null)).toBe(true);
    expect(seeded.find((e) => e.id === 'push-up')?.name).toBe('Push-Up');
    expect(enrolledCopy()).toEqual(before);
  });

  it('v22 adds the variants to a v21 install and touches nothing the lifter keeps', async () => {
    // Arrange: a v21 install running Progression, without the v22 rows, with a
    // pushdown setting, a logged pushdown set and the lifter's own rope pushdown.
    await seedTraining();
    db.insert(users).values({ id: 'u-1', email: null, authKind: 'local', displayName: 'R' }).run();
    const tplDays = db
      .select({ id: workoutDays.id })
      .from(workoutDays)
      .where(
        and(like(workoutDays.routineId, 'metri-progression%'), isNull(workoutDays.userProgramId)),
      )
      .all();
    const enrollment = enrollInProgram(
      'u-1',
      'metri-progression',
      tplDays.map((d) => ({ dayId: d.id, weekday: 2 })),
    );
    db.delete(exercises).where(inArray(exercises.id, V22_EXERCISES)).run();
    const stale = new Date(1_000);
    db.insert(exercises)
      .values({
        id: 'u1-rope',
        name: 'Rope Pushdown',
        category: 'arms',
        primaryMuscles: ['triceps'],
        secondaryMuscles: [],
        equipment: 'cable',
        isCustom: true,
        userId: 'u-1',
        updatedAt: stale,
      })
      .run();
    db.insert(exerciseSettings)
      .values({
        id: 'pushdown-setting',
        userId: 'u-1',
        exerciseId: 'tricep-pushdown',
        restSeconds: 60,
        alternativeExerciseIds: ['u1-rope'],
        updatedAt: stale,
      })
      .run();
    db.insert(workoutLogs)
      .values({
        id: 'log-1',
        userId: 'u-1',
        userProgramId: enrollment.id,
        workoutDayId: tplDays[0].id,
        weekNumber: 1,
        status: 'completed',
        startedAt: stale,
      })
      .run();
    db.insert(setLogs)
      .values({
        id: 'set-1',
        workoutLogId: 'log-1',
        exerciseId: 'tricep-pushdown',
        setNumber: 1,
        weightKg: 30,
        reps: 12,
      })
      .run();
    const kept = () => ({
      custom: db.select().from(exercises).where(eq(exercises.id, 'u1-rope')).all(),
      settings: db.select().from(exerciseSettings).all(),
      sets: db.select().from(setLogs).all(),
      slots: db.select().from(workoutDayExercises).all(),
      weeks: db.select().from(weekConfigs).all(),
      routines: db.select().from(routines).all(),
    });
    const before = kept();
    backTo('21');

    // Act
    await seedTraining();

    // Assert: every variant is a catalog row, flagged per side where it is one…
    const seeded = db.select().from(exercises).where(inArray(exercises.id, V22_EXERCISES)).all();
    expect(seeded.map((e) => e.id).sort()).toEqual([...V22_EXERCISES].sort());
    expect(seeded.every((e) => !e.isCustom && e.userId === null)).toBe(true);
    expect(
      seeded
        .filter((e) => e.unilateral)
        .map((e) => e.id)
        .sort(),
    ).toEqual([...V22_UNILATERAL].sort());
    // …and nothing the lifter keeps moved: their own exercise, settings,
    // history, the templates and the enrolled copy are as they were.
    expect(kept()).toEqual(before);
    expect(db.select().from(exercises).all()).toHaveLength(EXERCISE_SEEDS.length + 1);
  });

  // A pre-v4 id may be a row v4 handed to the lifter; the upsert would take it back.
  it('brings no pre-v4 id back with v22', () => {
    expect(V22_EXERCISES.filter((id) => PRE_V4_RETIRED.includes(id))).toEqual([]);
    expect(V22_EXERCISES.every((id) => EXERCISE_SEEDS.some((e) => e.id === id))).toBe(true);
  });

  it('v23 brings the two glute movements to an install that has the rest, its history untouched', async () => {
    await seedTraining();
    db.delete(exercises).where(inArray(exercises.id, V23_EXERCISES)).run();
    db.run(sql`UPDATE app_meta SET value = '22' WHERE key = 'training_seed_version'`);

    await seedTraining();

    const brought = db.select().from(exercises).where(inArray(exercises.id, V23_EXERCISES)).all();
    expect(brought.map((e) => [e.id, e.primaryMuscles, e.isCustom]).sort()).toEqual([
      ['cable-glute-kickback', ['glutes'], false],
      ['hip-abduction-machine', ['glutes'], false],
    ]);
    expect(V23_EXERCISES.filter((id) => PRE_V4_RETIRED.includes(id))).toEqual([]);
  });

  it('v13 re-seed stamps the RM-test week on an existing template routine and nothing else', async () => {
    await seedTraining();
    db.update(routines)
      .set({ rmTestWeek: null, name: 'Renamed by the lifter' })
      .where(eq(routines.id, 'metri-progression-p1'))
      .run();
    db.run(sql`UPDATE app_meta SET value = '12' WHERE key = 'training_seed_version'`);

    await seedTraining();

    const [p1] = db.select().from(routines).where(eq(routines.id, 'metri-progression-p1')).all();
    expect(p1.rmTestWeek).toBe(4);
    expect(p1.name).toBe('Renamed by the lifter');
  });

  it('v12 retires the 2-split phase-3 TEMPLATE and leaves an enrolled copy of it alone', async () => {
    // Arrange: a v11 install whose template still has the old r3 and a user enrolled in it.
    await seedTraining();
    db.insert(routines)
      .values({
        id: 'metri-foundations-r3',
        programId: 'metri-foundations',
        name: 'Phase 3 — Alternating A/B',
        orderIndex: 3,
        durationWeeks: 4,
      })
      .run();
    db.insert(workoutDays)
      .values({
        id: 'metri-foundations-r3-a',
        routineId: 'metri-foundations-r3',
        name: 'Side A',
        orderIndex: 1,
      })
      .run();
    db.insert(workoutDayExercises)
      .values({
        id: 'metri-foundations-r3-a-1-cable-crunch',
        workoutDayId: 'metri-foundations-r3-a',
        exerciseId: 'cable-crunch',
        orderIndex: 1,
        defaultRestSeconds: 90,
      })
      .run();
    db.insert(weekConfigs)
      .values({
        id: 'metri-foundations-r3-a-1-cable-crunch-w1',
        workoutDayExerciseId: 'metri-foundations-r3-a-1-cable-crunch',
        weekNumber: 1,
        sets: 4,
        reps: 20,
        restSeconds: 90,
        intensityType: 'rir',
      })
      .run();
    db.insert(userPrograms)
      .values({ id: 'up-old', userId: 'u-1', programId: 'metri-foundations', status: 'active' })
      .run();
    db.insert(routines)
      .values({
        id: 'copy-r3',
        programId: 'metri-foundations',
        name: 'Fase 3',
        orderIndex: 3,
        durationWeeks: 4,
        userProgramId: 'up-old',
      })
      .run();
    db.run(sql`UPDATE app_meta SET value = '11' WHERE key = 'training_seed_version'`);

    await seedTraining();

    const templateIds = db
      .select({ id: routines.id })
      .from(routines)
      .where(and(eq(routines.programId, 'metri-foundations'), isNull(routines.userProgramId)))
      .all()
      .map((r) => r.id)
      .sort();
    expect(templateIds).toEqual([
      'metri-foundations-r1',
      'metri-foundations-r2',
      'metri-foundations-r3w1',
      'metri-foundations-r3w2',
      'metri-foundations-r3w3',
      'metri-foundations-r3w4',
    ]);
    expect(
      db.select().from(workoutDays).where(eq(workoutDays.routineId, 'metri-foundations-r3')).all(),
    ).toHaveLength(0);
    expect(
      db
        .select()
        .from(weekConfigs)
        .where(eq(weekConfigs.id, 'metri-foundations-r3-a-1-cable-crunch-w1'))
        .all(),
    ).toHaveLength(0);
    expect(db.select().from(routines).where(eq(routines.id, 'copy-r3')).all()).toHaveLength(1);
  });
});
