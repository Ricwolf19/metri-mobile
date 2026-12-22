import { and, asc, desc, eq, gte, lt, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { exercises, setLogs, users, workoutDays, workoutLogs, type LoadDetail } from '@/db/schema';

import { dayBounds } from './dates';
import { isFreeSession } from './free-session';
import { setVolumeKg } from './load';

/**
 * Everything the app recorded on a calendar day — the data behind the day
 * detail sheet. Extensible by design: future feeds (weigh-ins, measurements)
 * add a field here + a block in the sheet, nothing else changes.
 */
export type LoggedSet = {
  setNumber: number;
  weightKg: number;
  /** How the load was built (kg); absent on pre-upgrade rows and in older callers. */
  load?: LoadDetail | null;
  reps: number;
  rir: number | null;
  rpe: number | null;
  isFailure: boolean;
  /** Epoch ms the set was logged — the session timeline's axis. */
  loggedAt: number;
};

type LoggedExercise = { exerciseId: string; name: string; sets: LoggedSet[] };

type WorkoutDaySummary = {
  logId: string;
  dayName: string;
  /** For the "split-N" display fallback when the split was never named. */
  dayOrder: number | null;
  /** A free session (`free-session.ts`): no split, named as what it is. */
  free: boolean;
  durationSeconds: number | null;
  setCount: number;
  volumeKg: number;
  /** Working sets grouped by exercise, in logging order. */
  exercises: LoggedExercise[];
};

export type DayDetail = {
  workouts: WorkoutDaySummary[];
  /** TDEE/BMR was computed this day. */
  tdeeComputed: boolean;
};

export const getDayDetail = (userId: string, dateKey: string): DayDetail => {
  const [start, end] = dayBounds(dateKey);

  const logs = db
    .select({ log: workoutLogs, day: workoutDays })
    .from(workoutLogs)
    .leftJoin(workoutDays, eq(workoutDays.id, workoutLogs.workoutDayId))
    .where(
      and(
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.status, 'completed'),
        gte(workoutLogs.completedAt, start),
        lt(workoutLogs.completedAt, end),
      ),
    )
    // Newest first, like every history list (C3).
    .orderBy(desc(workoutLogs.completedAt))
    .all();

  const workouts: WorkoutDaySummary[] = logs.map(({ log, day }) => {
    const sets = db
      .select({ set: setLogs, exerciseName: exercises.name })
      .from(setLogs)
      .leftJoin(exercises, eq(exercises.id, setLogs.exerciseId))
      .where(and(eq(setLogs.workoutLogId, log.id), eq(setLogs.isWarmup, false)))
      // Set numbers restart per exercise, so insertion order (rowid) is the
      // only tie-break that keeps exercises in the order they were logged.
      .orderBy(asc(setLogs.createdAt), sql`${setLogs}.rowid`)
      .all();
    const byExercise = new Map<string, LoggedExercise>();
    for (const { set, exerciseName } of sets) {
      const entry = byExercise.get(set.exerciseId) ?? {
        exerciseId: set.exerciseId,
        name: exerciseName ?? '—',
        sets: [],
      };
      entry.sets.push({
        setNumber: set.setNumber,
        weightKg: set.weightKg,
        reps: set.reps,
        load: set.load,
        rir: set.rir,
        rpe: set.rpe,
        isFailure: set.isFailure,
        loggedAt: set.createdAt.getTime(),
      });
      byExercise.set(set.exerciseId, entry);
    }
    return {
      logId: log.id,
      dayName: day?.name ?? '—',
      dayOrder: day?.orderIndex ?? null,
      free: isFreeSession(log),
      durationSeconds: log.durationSeconds,
      setCount: sets.length,
      // Unrounded: the sheet rounds in the display unit; whole kg first read a lb
      // gym's 100 × 20 as "1999.5 lb".
      volumeKg: sets.reduce((sum, { set }) => sum + setVolumeKg(set), 0),
      exercises: [...byExercise.values()],
    };
  });

  const [u] = db
    .select({ bmrComputedAt: users.bmrComputedAt })
    .from(users)
    .where(eq(users.id, userId))
    .all();
  const tdeeComputed = !!u?.bmrComputedAt && u.bmrComputedAt >= start && u.bmrComputedAt < end;

  return { workouts, tdeeComputed };
};
