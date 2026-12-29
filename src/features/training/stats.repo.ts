import { and, asc, eq, gte } from 'drizzle-orm';

import { db } from '@/db/client';
import { exercises, setLogs, workoutLogs, type Equipment, type LoadDetail } from '@/db/schema';

import { localDateKey } from './adherence.repo';
import type { LoadedSet, MuscleIndex } from './muscle-load';

/** One working set as the history reads it: enough to rate it (`rateSets`) and to count its volume. */
type HistorySet = {
  weightKg: number;
  reps: number;
  /** Lets volume count two dumbbells (`setVolumeKg`) and a machine's history be told apart. */
  load: LoadDetail | null;
  setNumber: number;
  createdAt: Date;
  rir: number | null;
  isFailure: boolean;
  rpe: number | null;
};

export type ExerciseSession = {
  logId: string;
  startedAt: Date;
  completedAt: Date;
  /** Working sets in the order they were logged. */
  sets: HistorySet[];
};

type HistoryRow = HistorySet & {
  logId: string;
  startedAt: Date;
  completedAt: Date | null;
};

/** What every history read selects: the set, its effort, and when its session ran. */
const historyColumns = {
  logId: workoutLogs.id,
  startedAt: workoutLogs.startedAt,
  completedAt: workoutLogs.completedAt,
  weightKg: setLogs.weightKg,
  reps: setLogs.reps,
  load: setLogs.load,
  setNumber: setLogs.setNumber,
  createdAt: setLogs.createdAt,
  rir: setLogs.rir,
  isFailure: setLogs.isFailure,
  rpe: setLogs.rpe,
};

/**
 * Sessions OLDEST first by start, then id — the order records are read in
 * (`records.ts`: equal starts from a sync or an import are told apart by id) —
 * and each session's sets in the order they were logged.
 */
const historyOrder = [
  asc(workoutLogs.startedAt),
  asc(workoutLogs.id),
  asc(setLogs.setNumber),
  asc(setLogs.createdAt),
];

/** One exercise's working sets in the lifter's own COMPLETED sessions: every history read's filter. */
const ownHistoryOf = (userId: string, exerciseId: string) => [
  eq(workoutLogs.userId, userId),
  eq(workoutLogs.status, 'completed'),
  eq(setLogs.exerciseId, exerciseId),
  eq(setLogs.isWarmup, false),
];

/**
 * Live: every completed working set of one exercise, the lifter's own,
 * oldest session first (deps: user + exercise). A reopened session is in
 * progress, so it is in nobody's history until it is finished again.
 */
export const exerciseHistoryQuery = (userId: string, exerciseId: string) =>
  db
    .select(historyColumns)
    .from(setLogs)
    .innerJoin(workoutLogs, eq(workoutLogs.id, setLogs.workoutLogId))
    .where(and(...ownHistoryOf(userId, exerciseId)))
    .orderBy(...historyOrder);

/** Rows of one exercise (already ordered by session, then set) folded into sessions. */
export const groupSessions = (rows: readonly HistoryRow[]): ExerciseSession[] => {
  const sessions: ExerciseSession[] = [];
  for (const r of rows) {
    const { logId, startedAt, completedAt, ...set } = r;
    const last = sessions[sessions.length - 1];
    if (last?.logId === logId) last.sets.push(set);
    else sessions.push({ logId, startedAt, completedAt: completedAt ?? startedAt, sets: [set] });
  }
  return sessions;
};

/** Live: every completed working set since `since`, across exercises, with the
 * exercise's stored name and equipment riding along so the section needs no second read. */
export const exerciseSetsSinceQuery = (userId: string, since: Date) =>
  db
    .select({
      ...historyColumns,
      exerciseId: setLogs.exerciseId,
      exerciseName: exercises.name,
      equipment: exercises.equipment,
    })
    .from(setLogs)
    .innerJoin(workoutLogs, eq(workoutLogs.id, setLogs.workoutLogId))
    .innerJoin(exercises, eq(exercises.id, setLogs.exerciseId))
    .where(
      and(
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.status, 'completed'),
        eq(setLogs.isWarmup, false),
        gte(workoutLogs.completedAt, since),
      ),
    )
    .orderBy(...historyOrder);

type ExerciseRow = HistoryRow & {
  exerciseId: string;
  exerciseName: string;
  equipment: Equipment | null;
};

/** The rows of `exerciseSetsSinceQuery` as sessions per exercise, plus each exercise's stored name and kit. */
export const groupByExercise = (
  rows: readonly ExerciseRow[],
): {
  sessions: Map<string, ExerciseSession[]>;
  names: Map<string, string>;
  equipment: Map<string, Equipment | null>;
} => {
  const byExercise = new Map<string, HistoryRow[]>();
  const names = new Map<string, string>();
  const equipment = new Map<string, Equipment | null>();
  for (const { exerciseId, exerciseName, equipment: kit, ...row } of rows) {
    const list = byExercise.get(exerciseId) ?? [];
    list.push(row);
    byExercise.set(exerciseId, list);
    names.set(exerciseId, exerciseName);
    equipment.set(exerciseId, kit);
  }
  return {
    sessions: new Map([...byExercise.entries()].map(([id, list]) => [id, groupSessions(list)])),
    names,
    equipment,
  };
};

/* ── Body-map + trend inputs ─────────────────────────────────────────────── */

/** exerciseId → muscle attribution, for {@link muscleLoadFor}. Small table, so
 * it is read whole rather than joined per set. */
export const muscleIndex = (): MuscleIndex =>
  new Map(
    db
      .select({
        id: exercises.id,
        primary: exercises.primaryMuscles,
        secondary: exercises.secondaryMuscles,
        category: exercises.category,
        equipment: exercises.equipment,
      })
      .from(exercises)
      .all()
      .map(({ id, ...muscles }) => [id, muscles]),
  );

/** Completed working sets since `since`, shaped for the pure muscle models. */
export const loadedSets = (userId: string, since: Date): LoadedSet[] =>
  db
    .select({
      exerciseId: setLogs.exerciseId,
      reps: setLogs.reps,
      weightKg: setLogs.weightKg,
      rir: setLogs.rir,
      isFailure: setLogs.isFailure,
      rpe: setLogs.rpe,
      createdAt: setLogs.createdAt,
    })
    .from(setLogs)
    .innerJoin(workoutLogs, eq(workoutLogs.id, setLogs.workoutLogId))
    .where(
      and(
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.status, 'completed'),
        eq(setLogs.isWarmup, false),
        gte(setLogs.createdAt, since),
      ),
    )
    .all()
    .map((r) => ({
      exerciseId: r.exerciseId,
      reps: r.reps,
      weightKg: r.weightKg,
      rir: r.rir,
      isFailure: r.isFailure,
      rpe: r.rpe,
      at: r.createdAt.getTime(),
    }));

export type MonthCount = { month: string; label: string; count: number };

/** Completed sessions per calendar month, oldest → newest, zero-filled. */
export const monthlyWorkouts = (userId: string, months = 6): MonthCount[] => {
  const rows = db
    .select({ completedAt: workoutLogs.completedAt })
    .from(workoutLogs)
    .where(and(eq(workoutLogs.userId, userId), eq(workoutLogs.status, 'completed')))
    .all();

  const buckets = new Map<string, number>();
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.set(localDateKey(d).slice(0, 7), 0);
  }
  for (const r of rows) {
    if (!r.completedAt) continue;
    const key = localDateKey(r.completedAt).slice(0, 7);
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  return [...buckets.entries()].map(([month, count]) => ({
    month,
    label: month.slice(5),
    count,
  }));
};

/** exerciseId → display name, for the muscle drilldown. */
export const exerciseNames = (): ReadonlyMap<string, string> =>
  new Map(
    db
      .select({ id: exercises.id, name: exercises.name })
      .from(exercises)
      .all()
      .map((e) => [e.id, e.name]),
  );
