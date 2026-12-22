import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  appMeta,
  exercises,
  programs,
  routines,
  setLogs,
  trainingDays,
  userPrograms,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
  workoutLogs,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

import { FREE_ADDED_SETS, FREE_SESSION_ID, isFreeSession } from './free-session';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));
vi.mock('@/lib/telemetry', () => ({ captureError: vi.fn() }));
// The rest bookkeeping reads MMKV, which has no node build.
vi.mock('./rest-taken', () => ({ restTaken: { clear: vi.fn() } }));
vi.mock('@/features/notifications/rest-notification', () => ({
  endRest: vi.fn(async () => {}),
  endSession: vi.fn(async () => {}),
}));

const { db } = await import('@/db/client');
const { addDay, addRoutine, addSlot, createCustomProgram } = await import('./authoring.repo');
const { enrollInProgram } = await import('./enroll');
const { addSessionExercise } = await import('./session-add');
const { closeSession } = await import('./close-session');
const { muscleIndex } = await import('./stats.repo');
const { suggestionHistory, ratedSessionsOf } = await import('./strength.repo');
const {
  deleteWorkout,
  freeSessionsQuery,
  getWorkout,
  logSet,
  previousSessionSets,
  previousSplitSession,
  startFreeSession,
  startWorkout,
} = await import('./session.repo');

const USER = 'u-1';

const enroll = () => {
  const program = createCustomProgram(USER, { name: 'PPL' });
  const base = addRoutine(program.id, null, { name: 'Base', durationWeeks: 2 });
  const push = addDay(base.id, null, { name: 'Push' });
  addSlot(push.id, null, 'bench');
  const enrollment = enrollInProgram(USER, program.id, [{ dayId: push.id, weekday: 2 }]);
  const [day] = db
    .select()
    .from(workoutDays)
    .where(eq(workoutDays.userProgramId, enrollment.id))
    .all();
  return { enrollment, day };
};

const reloadEnrollment = (id: string) =>
  db.select().from(userPrograms).where(eq(userPrograms.id, id)).all()[0];

const dayMark = (date: string) =>
  db.select().from(trainingDays).where(eq(trainingDays.date, date)).all()[0] ?? null;

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** A free session with one working set of `exerciseId`, finished. */
const freeSessionWith = (exerciseId: string, weightKg: number) => {
  const log = startFreeSession(USER)!;
  addSessionExercise({ logId: log.id, userId: USER, exerciseId, keep: true, locale: 'en' });
  logSet({ workoutLogId: log.id, exerciseId, weightKg, reps: 5 });
  closeSession('finish', log.id, USER);
  return log;
};

describe('free sessions', () => {
  beforeEach(() => {
    for (const t of [
      appMeta,
      trainingDays,
      setLogs,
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
    db.insert(exercises)
      .values(
        ['bench', 'squat'].map((id) => ({
          id,
          name: id,
          category: 'chest' as const,
          primaryMuscles: [],
        })),
      )
      .run();
  });

  it('opens empty on the sentinel, one open session per lifter', () => {
    const log = startFreeSession(USER)!;
    expect(log).toMatchObject({
      userProgramId: FREE_SESSION_ID,
      workoutDayId: FREE_SESSION_ID,
      status: 'in_progress',
      plannedSnapshot: [],
    });
    expect(isFreeSession(log)).toBe(true);
    expect(startFreeSession(USER)).toBeNull();
    expect(startFreeSession('')).toBeNull();
  });

  it('adds exercises for today only, asking no effort, never writing a slot', () => {
    const log = startFreeSession(USER)!;
    const entry = addSessionExercise({
      logId: log.id,
      userId: USER,
      exerciseId: 'squat',
      keep: true,
      locale: 'en',
    });
    expect(entry).toMatchObject({ exerciseId: 'squat', setGroups: FREE_ADDED_SETS });
    expect(entry?.added).toBeDefined();
    expect(db.select().from(workoutDayExercises).all()).toEqual([]);
    expect(getWorkout(log.id)?.plannedSnapshot).toHaveLength(1);
  });

  it('marks its day "other activity" and moves no program', () => {
    const { enrollment } = enroll();
    const log = freeSessionWith('bench', 60);
    expect(getWorkout(log.id)?.status).toBe('completed');
    expect(dayMark(today())).toMatchObject({ status: 'active', workoutLogId: log.id });
    expect(reloadEnrollment(enrollment.id)).toMatchObject({ currentWeek: 1, status: 'active' });
    expect(freeSessionsQuery(USER).all()).toEqual([
      expect.objectContaining({ id: log.id, setCount: 1, volumeKg: 300 }),
    ]);
  });

  it("leaves a day a program's session trained as it is, and takes it over once that one is deleted", () => {
    const { enrollment, day } = enroll();
    const program = startWorkout(USER, enrollment.id, day.id, 1);
    logSet({ workoutLogId: program.id, exerciseId: 'bench', weightKg: 80, reps: 5 });
    closeSession('finish', program.id, USER);
    expect(dayMark(today())).toMatchObject({ status: 'trained', workoutLogId: program.id });

    const free = freeSessionWith('squat', 100);
    expect(dayMark(today())).toMatchObject({ status: 'trained', workoutLogId: program.id });

    deleteWorkout(program.id);
    expect(dayMark(today())).toMatchObject({
      status: 'active',
      workoutLogId: free.id,
      workoutDayId: null,
    });
  });

  it('is discarded when finished with nothing logged', () => {
    const log = startFreeSession(USER)!;
    expect(closeSession('finish', log.id, USER)).toBe(true);
    expect(getWorkout(log.id)?.status).toBe('abandoned');
    expect(dayMark(today())).toBeNull();
  });

  it("is logged, never continued from: a program's session reads past it, a free one reads anything", () => {
    const { enrollment, day } = enroll();
    const program = startWorkout(USER, enrollment.id, day.id, 1);
    logSet({ workoutLogId: program.id, exerciseId: 'bench', weightKg: 80, reps: 5 });
    closeSession('finish', program.id, USER);
    // An hour before the free one: sessions in the same millisecond would tie on order.
    db.update(workoutLogs)
      .set({
        startedAt: new Date(Date.now() - 7_200_000),
        completedAt: new Date(Date.now() - 3_600_000),
      })
      .where(eq(workoutLogs.id, program.id))
      .run();
    const free = freeSessionWith('bench', 50);

    const next = startWorkout(USER, enrollment.id, day.id, 2);
    expect(previousSessionSets(next, ['bench']).get('bench')?.logId).toBe(program.id);
    closeSession('abandon', next.id, USER);

    const another = startFreeSession(USER)!;
    expect(previousSessionSets(another, ['bench']).get('bench')?.logId).toBe(free.id);
    expect(previousSplitSession(another)).toBeNull();

    // The set suggestion is a program's progression: it never reads the free session.
    const history = suggestionHistory(USER, 'bench', new Date(Date.now() + 60_000), muscleIndex());
    expect(history.sessions.map((s) => s.logId)).toEqual([program.id]);
    // Records and progress are what was lifted: they read both.
    expect(ratedSessionsOf(USER, 'bench').map((s) => s.logId)).toEqual([program.id, free.id]);
  });
});
