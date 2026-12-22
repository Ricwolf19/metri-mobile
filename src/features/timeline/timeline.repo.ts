import { and, asc, desc, eq, gte, inArray, lt, min, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  bodyGoals,
  bodyMeasurements,
  bodyMetrics,
  dayMarks,
  exercises,
  foodLogs,
  programs,
  progressCheckins,
  progressPhotos,
  setLogs,
  userPrograms,
  workoutDays,
  workoutLogs,
} from '@/db/schema';
import { localDateKey } from '@/features/training/dates';
import { firstInjuryDay } from '@/features/training/injuries/injuries.repo';
import { exerciseDisplayName } from '@/features/training/labels';
import { seriesRecords } from '@/features/training/records';
import { groupByExercise } from '@/features/training/stats.repo';
import { isLoadless, rateSessions } from '@/features/training/strength';
import type { Locale } from '@/i18n';

import type { SessionRecordLine } from './events';

/**
 * The timeline's reads, each bounded to the window being shown (`from`) so a
 * long history is paged, never read whole — the one exception is records,
 * which need every earlier session of the exercises the window trained
 * (`sessionRecordsFor`). Owner-scoped throughout; the live queries are bound
 * through `useLiveQuery` with their arguments as deps (`useTimeline`).
 */

/**
 * Live: the lifter's completed sessions that ENDED from `from`, newest first,
 * with the split's name and their working-set totals — `programSessionsQuery`'s
 * shape across every enrollment. A `skipped` log is a cursor record, not a
 * session, and a reopened one is in progress: neither is here.
 */
export const timelineSessionsQuery = (userId: string, from: Date) =>
  db
    .select({
      id: workoutLogs.id,
      startedAt: workoutLogs.startedAt,
      completedAt: workoutLogs.completedAt,
      durationSeconds: workoutLogs.durationSeconds,
      // A free session's sentinel (`free-session.ts`): it has no split to name.
      userProgramId: workoutLogs.userProgramId,
      dayName: workoutDays.name,
      dayOrder: workoutDays.orderIndex,
      setCount: sql<number>`count(${setLogs.id})`,
      // Only two dumbbells double the typed number (`load.ts` `setVolumeKg`, in SQL).
      volumeKg: sql<number>`coalesce(sum(${setLogs.weightKg} * ${setLogs.reps} * coalesce(json_extract(${setLogs.load}, '$.hands'), 1)), 0)`,
    })
    .from(workoutLogs)
    .leftJoin(workoutDays, eq(workoutDays.id, workoutLogs.workoutDayId))
    .leftJoin(setLogs, and(eq(setLogs.workoutLogId, workoutLogs.id), eq(setLogs.isWarmup, false)))
    .where(
      and(
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.status, 'completed'),
        gte(workoutLogs.completedAt, from),
      ),
    )
    .groupBy(workoutLogs.id)
    .orderBy(desc(workoutLogs.completedAt));

/** Live: each tape site's newest reading before `before` ('YYYY-MM-DD') — what the window's first readings change from. */
export const tapeBeforeQuery = (userId: string, before: string) =>
  db
    .select({
      site: bodyMeasurements.site,
      // SQLite reads a bare column beside max() from the row holding the max: the newest reading.
      valueCm: bodyMeasurements.valueCm,
      date: sql<string>`max(${bodyMeasurements.date})`,
    })
    .from(bodyMeasurements)
    .where(and(eq(bodyMeasurements.userId, userId), lt(bodyMeasurements.date, before)))
    .groupBy(bodyMeasurements.site);

/** Live: the check-ins dated from `from`. */
export const checkinsSinceQuery = (userId: string, from: string) =>
  db
    .select({
      id: progressCheckins.id,
      date: progressCheckins.date,
      createdAt: progressCheckins.createdAt,
    })
    .from(progressCheckins)
    .where(and(eq(progressCheckins.userId, userId), gte(progressCheckins.date, from)));

/**
 * Live: the photos and clips of the check-ins dated from `from` — metadata
 * only; a row draws a thumbnail solely while the photos are unlocked.
 */
export const checkinMediaSinceQuery = (userId: string, from: string) =>
  db
    .select({
      id: progressPhotos.id,
      checkinId: progressPhotos.checkinId,
      kind: progressPhotos.kind,
      pose: progressPhotos.pose,
      thumbUri: progressPhotos.thumbUri,
      durationMs: progressPhotos.durationMs,
      takenAt: progressPhotos.takenAt,
    })
    .from(progressPhotos)
    .innerJoin(progressCheckins, eq(progressCheckins.id, progressPhotos.checkinId))
    .where(
      and(
        eq(progressPhotos.userId, userId),
        eq(progressCheckins.userId, userId),
        gte(progressCheckins.date, from),
      ),
    );

/** Live: the diary from `from`, summed per day and meal — a day is one event, never every food. */
export const foodDaysQuery = (userId: string, from: string) =>
  db
    .select({
      date: foodLogs.date,
      meal: foodLogs.meal,
      kcal: sql<number>`coalesce(sum(${foodLogs.kcal}), 0)`,
      entries: sql<number>`count(${foodLogs.id})`,
    })
    .from(foodLogs)
    .where(and(eq(foodLogs.userId, userId), gte(foodLogs.date, from)))
    .groupBy(foodLogs.date, foodLogs.meal);

/**
 * Live: every enrollment of the lifter with the name of the template it came
 * from (null once that template was deleted). A handful of rows, read whole.
 */
export const enrollmentsQuery = (userId: string) =>
  db
    .select({
      id: userPrograms.id,
      programId: userPrograms.programId,
      status: userPrograms.status,
      startedAt: userPrograms.startedAt,
      completedAt: userPrograms.completedAt,
      name: programs.name,
    })
    .from(userPrograms)
    .leftJoin(programs, eq(programs.id, userPrograms.programId))
    .where(eq(userPrograms.userId, userId));

/**
 * The records the sessions `logIds` set (`records.ts`), by session, in the
 * order their exercises were trained. A record is read against EVERY earlier
 * completed session of the exercise, so this reads the whole history of the
 * exercises those sessions trained — and of no other. Synchronous: the caller
 * re-reads it when the window's sessions change.
 */
export const sessionRecordsFor = (
  userId: string,
  logIds: readonly string[],
  locale: Locale,
): Map<string, SessionRecordLine[]> => {
  if (!logIds.length) return new Map();
  const owned = [eq(workoutLogs.userId, userId), eq(workoutLogs.status, 'completed')];
  const trained = db
    .selectDistinct({ exerciseId: setLogs.exerciseId })
    .from(setLogs)
    .where(and(inArray(setLogs.workoutLogId, [...logIds]), eq(setLogs.isWarmup, false)))
    .all()
    .map((r) => r.exerciseId);
  if (!trained.length) return new Map();
  const wanted = new Set(logIds);
  const out = new Map<string, (SessionRecordLine & { at: number })[]>();

  const rows = db
    .select({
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
      restBeforeSeconds: setLogs.restBeforeSeconds,
      exerciseId: setLogs.exerciseId,
      exerciseName: exercises.name,
      equipment: exercises.equipment,
    })
    .from(setLogs)
    .innerJoin(workoutLogs, eq(workoutLogs.id, setLogs.workoutLogId))
    .innerJoin(exercises, eq(exercises.id, setLogs.exerciseId))
    .where(and(...owned, eq(setLogs.isWarmup, false), inArray(setLogs.exerciseId, trained)))
    // Each exercise's sessions oldest first by start then id — the order records are read in.
    .orderBy(
      asc(setLogs.exerciseId),
      asc(workoutLogs.startedAt),
      asc(workoutLogs.id),
      asc(setLogs.setNumber),
      asc(setLogs.createdAt),
    )
    .all();

  const { sessions, names, equipment } = groupByExercise(rows);
  for (const [exerciseId, history] of sessions) {
    const rated = rateSessions(history);
    const records = seriesRecords(rated, { loadless: isLoadless(equipment.get(exerciseId)) });
    rated.forEach((session, i) => {
      const record = records[i];
      if (!record || !wanted.has(session.logId)) return;
      const list = out.get(session.logId) ?? [];
      list.push({
        exerciseId,
        name: exerciseDisplayName(
          { id: exerciseId, name: names.get(exerciseId) ?? exerciseId },
          locale,
        ),
        record,
        at: session.sets[0]?.at ?? 0,
      });
      out.set(session.logId, list);
    });
  }
  return new Map(
    [...out].map(([logId, list]) => [
      logId,
      list.sort((a, b) => a.at - b.at).map(({ at: _at, ...line }) => line),
    ]),
  );
};

/**
 * The first day anything was recorded, or null with nothing at all: whether
 * "Load earlier" has anything left to load, and whether the timeline is empty.
 */
export const firstRecordedDay = (userId: string): string | null => {
  const firstOf = (value: Date | string | null | undefined): string | null =>
    value == null ? null : typeof value === 'string' ? value : localDateKey(value);
  const candidates = [
    firstOf(
      db
        .select({ v: min(workoutLogs.completedAt) })
        .from(workoutLogs)
        .where(and(eq(workoutLogs.userId, userId), eq(workoutLogs.status, 'completed')))
        .all()[0]?.v,
    ),
    firstOf(
      db
        .select({ v: min(bodyMetrics.date) })
        .from(bodyMetrics)
        .where(eq(bodyMetrics.userId, userId))
        .all()[0]?.v,
    ),
    firstOf(
      db
        .select({ v: min(bodyMeasurements.date) })
        .from(bodyMeasurements)
        .where(eq(bodyMeasurements.userId, userId))
        .all()[0]?.v,
    ),
    firstOf(
      db
        .select({ v: min(progressCheckins.date) })
        .from(progressCheckins)
        .where(eq(progressCheckins.userId, userId))
        .all()[0]?.v,
    ),
    firstOf(
      db
        .select({ v: min(foodLogs.date) })
        .from(foodLogs)
        .where(eq(foodLogs.userId, userId))
        .all()[0]?.v,
    ),
    // A day marked fasted is a food day of its own, with nothing logged in it.
    firstOf(
      db
        .select({ v: min(dayMarks.date) })
        .from(dayMarks)
        .where(
          and(
            eq(dayMarks.userId, userId),
            eq(dayMarks.kind, 'food'),
            eq(dayMarks.status, 'fasted'),
          ),
        )
        .all()[0]?.v,
    ),
    firstOf(
      db
        .select({ v: min(bodyGoals.startDate) })
        .from(bodyGoals)
        .where(eq(bodyGoals.userId, userId))
        .all()[0]?.v,
    ),
    firstOf(
      db
        .select({ v: min(userPrograms.startedAt) })
        .from(userPrograms)
        .where(eq(userPrograms.userId, userId))
        .all()[0]?.v,
    ),
    firstInjuryDay(userId),
  ].filter((d): d is string => d != null);
  return candidates.length ? candidates.sort()[0] : null;
};
