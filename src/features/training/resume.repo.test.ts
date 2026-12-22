import { and, eq, isNull } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  appMeta,
  exercises,
  programs,
  routines,
  trainingDays,
  userPrograms,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
  workoutLogs,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { addDay, addRoutine, addSlot, createCustomProgram, deleteProgramTree } =
  await import('./authoring.repo');
const { abandonEnrollment, enrollInProgram, setEnrollmentPosition } = await import('./enroll');
const { reconcileAutoAdherence } = await import('./auto-adherence.repo');
const { resumableEnrollmentsQuery, resumeEnrollment } = await import('./resume.repo');
const { startFreeSession } = await import('./session.repo');
const { deleteCustomExercise } = await import('./exercises.repo');

const USER = 'u-1';

/** A program of two phases, Base (2 weeks, Monday) then Peak (1 week, Friday), enrolled. */
const enroll = (name = 'PPL') => {
  const program = createCustomProgram(USER, { name });
  const base = addRoutine(program.id, null, { name: 'Base', durationWeeks: 2 });
  const baseDay = addDay(base.id, null, { name: 'Push' });
  addSlot(baseDay.id, null, 'ex-1');
  const peak = addRoutine(program.id, null, { name: 'Peak', durationWeeks: 1 });
  const peakDay = addDay(peak.id, null, { name: 'Full' });
  addSlot(peakDay.id, null, 'ex-1');
  const enrollment = enrollInProgram(USER, program.id, [
    { dayId: baseDay.id, weekday: 2 },
    { dayId: peakDay.id, weekday: 6 },
  ]);
  return { program, enrollment };
};

const reload = (id: string) =>
  db.select().from(userPrograms).where(eq(userPrograms.id, id)).all()[0];

const copyRoutines = (userProgramId: string) =>
  db.select().from(routines).where(eq(routines.userProgramId, userProgramId)).all();

describe('continuing an ended program', () => {
  beforeEach(() => {
    for (const t of [
      appMeta,
      trainingDays,
      workoutLogs,
      weekConfigs,
      workoutDayExercises,
      workoutDays,
      routines,
      userPrograms,
      programs,
      exercises,
    ])
      db.delete(t).run();
  });

  it('keeps the copy on abandon and picks it up at the phase and week it stood on', () => {
    const { enrollment } = enroll();
    const peak = copyRoutines(enrollment.id).find((r) => r.name === 'Peak')!;
    setEnrollmentPosition(enrollment.id, peak.id, 1);
    abandonEnrollment(enrollment.id);

    expect(reload(enrollment.id).status).toBe('abandoned');
    expect(copyRoutines(enrollment.id)).toHaveLength(2);
    expect(
      resumableEnrollmentsQuery(USER)
        .all()
        .map((r) => r.enrollment.id),
    ).toEqual([enrollment.id]);

    expect(resumeEnrollment(USER, enrollment.id)).toBe('resumed');
    expect(reload(enrollment.id)).toMatchObject({
      status: 'active',
      currentRoutineId: peak.id,
      currentWeek: 1,
      // Peak trains on Friday: the schedule is the current phase's.
      trainingWeekdays: [6],
    });
    expect(resumableEnrollmentsQuery(USER).all()).toEqual([]);
  });

  it('ends the program running now, which can be continued in its turn', () => {
    const first = enroll('First').enrollment;
    abandonEnrollment(first.id);
    const second = enroll('Second').enrollment;

    expect(resumeEnrollment(USER, first.id)).toBe('resumed');
    expect(reload(first.id).status).toBe('active');
    expect(reload(second.id).status).toBe('abandoned');
    expect(
      resumableEnrollmentsQuery(USER)
        .all()
        .map((r) => r.enrollment.id),
    ).toEqual([second.id]);
  });

  it("is refused while a program's session is open, never for a free session", () => {
    const first = enroll('First').enrollment;
    abandonEnrollment(first.id);
    const second = enroll('Second').enrollment;
    const days = db
      .select()
      .from(workoutDays)
      .where(eq(workoutDays.userProgramId, second.id))
      .all();
    db.insert(workoutLogs)
      .values({
        id: 'open',
        userId: USER,
        userProgramId: second.id,
        workoutDayId: days[0].id,
        weekNumber: 1,
        status: 'in_progress',
      })
      .run();
    expect(resumeEnrollment(USER, first.id)).toBe('sessionOpen');
    expect(reload(second.id).status).toBe('active');

    db.delete(workoutLogs).run();
    expect(startFreeSession(USER)).not.toBeNull();
    expect(resumeEnrollment(USER, first.id)).toBe('resumed');
  });

  it('never fills the days it was ended with misses', () => {
    const { enrollment } = enroll();
    db.update(userPrograms)
      .set({ startedAt: new Date(2026, 10, 2, 9) })
      .where(eq(userPrograms.id, enrollment.id))
      .run();
    // Ended on Monday 9 Nov, the days before it judged; then two Mondays pass.
    reconcileAutoAdherence(USER, '2026-11-09');
    abandonEnrollment(enrollment.id);
    expect(reconcileAutoAdherence(USER, '2026-11-30')).toBe(0);
    resumeEnrollment(USER, enrollment.id, '2026-11-30');

    expect(reconcileAutoAdherence(USER, '2026-11-30')).toBe(0);
    const missed = db.select().from(trainingDays).all();
    // Only the Monday it ran through (2 Nov) is a miss; 16 and 23 Nov are not.
    expect(missed.map((d) => d.date)).toEqual(['2026-11-02']);
    // From the day it runs again, a planned day passing empty is missed as ever.
    expect(reconcileAutoAdherence(USER, '2026-12-01')).toBe(1);
    expect(
      db
        .select()
        .from(trainingDays)
        .all()
        .map((d) => d.date),
    ).toContain('2026-11-30');
  });

  // Senior review, 2026-12-21: the settle moved the bookmark past the running program's
  // passed planned days before anything judged them, so they never read missed.
  it("judges the running program's passed planned days before it is ended", () => {
    const first = enroll('First').enrollment;
    abandonEnrollment(first.id);
    const second = enroll('Second').enrollment;
    db.update(userPrograms)
      .set({ startedAt: new Date(2026, 10, 2, 9) })
      .where(eq(userPrograms.id, second.id))
      .run();
    // Judged through Sunday 1 Nov; Monday 2 Nov (planned) has passed by Tuesday, unjudged.
    reconcileAutoAdherence(USER, '2026-11-02');
    expect(db.select().from(trainingDays).all()).toEqual([]);

    expect(resumeEnrollment(USER, first.id, '2026-11-03')).toBe('resumed');
    expect(
      db
        .select()
        .from(trainingDays)
        .all()
        .map((d) => [d.date, d.status]),
    ).toEqual([['2026-11-02', 'skipped']]);
  });

  it('cannot continue an enrollment an older build ended (its copy deleted), nor one whose program is gone', () => {
    const legacy = enroll('Legacy').enrollment;
    abandonEnrollment(legacy.id);
    db.delete(routines).where(eq(routines.userProgramId, legacy.id)).run();
    expect(resumeEnrollment(USER, legacy.id)).toBe('gone');

    const { program, enrollment } = enroll('Gone');
    abandonEnrollment(enrollment.id);
    expect(deleteProgramTree(program.id)).toBe(true);
    // The copy stays (its sessions read their splits' names from it), but nothing resumes it.
    expect(copyRoutines(enrollment.id)).toHaveLength(2);
    expect(resumeEnrollment(USER, enrollment.id)).toBe('gone');
    expect(resumableEnrollmentsQuery(USER).all()).toEqual([]);
  });

  // Senior review, 2026-12-21: every account's ended copies counted as "ended", so another
  // account's ended copy freed this lifter's exercise and lost its slots with it.
  it("never reads another account's ended copy as this lifter's", () => {
    db.insert(exercises)
      .values({ id: 'ex-1', name: 'My Move', category: 'core', isCustom: true, userId: USER })
      .run();
    const { enrollment } = enroll();
    // The template plans it too: delete that first, as the editor would.
    db.delete(workoutDayExercises)
      .where(
        and(eq(workoutDayExercises.exerciseId, 'ex-1'), isNull(workoutDayExercises.userProgramId)),
      )
      .run();
    // The copy belongs to another account on this device, ended there.
    db.update(userPrograms)
      .set({ userId: 'u-2', status: 'abandoned' })
      .where(eq(userPrograms.id, enrollment.id))
      .run();
    const copySlots = () =>
      db
        .select()
        .from(workoutDayExercises)
        .where(eq(workoutDayExercises.userProgramId, enrollment.id))
        .all();
    expect(copySlots().length).toBeGreaterThan(0);

    expect(deleteCustomExercise('ex-1', USER)).toBe(false);
    expect(copySlots().length).toBeGreaterThan(0);
  });

  it('lets a custom exercise only an ended program plans be deleted, its slots with it', () => {
    db.insert(exercises)
      .values({ id: 'ex-1', name: 'My Move', category: 'core', isCustom: true, userId: USER })
      .run();
    const { enrollment } = enroll();
    const slots = () =>
      db
        .select()
        .from(workoutDayExercises)
        .where(eq(workoutDayExercises.userProgramId, enrollment.id))
        .all();
    // The template plans it too: delete that first, as the editor would.
    db.delete(workoutDayExercises).where(eq(workoutDayExercises.exerciseId, 'ex-1')).run();
    db.insert(workoutDayExercises)
      .values({
        id: 'copy-slot',
        workoutDayId: db
          .select()
          .from(workoutDays)
          .where(eq(workoutDays.userProgramId, enrollment.id))
          .all()[0].id,
        exerciseId: 'ex-1',
        userProgramId: enrollment.id,
      })
      .run();
    db.insert(weekConfigs)
      .values({
        id: 'copy-week',
        workoutDayExerciseId: 'copy-slot',
        weekNumber: 1,
        sets: 3,
        reps: 8,
      })
      .run();

    expect(deleteCustomExercise('ex-1', USER)).toBe(false);
    abandonEnrollment(enrollment.id);
    expect(deleteCustomExercise('ex-1', USER)).toBe(true);
    expect(slots()).toEqual([]);
    expect(db.select().from(weekConfigs).where(eq(weekConfigs.id, 'copy-week')).all()).toEqual([]);
  });
});
