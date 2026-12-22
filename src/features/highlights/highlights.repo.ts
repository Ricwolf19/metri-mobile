import { and, asc, eq, gte, lt, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  bodyMeasurements,
  bodyMetrics,
  exercises,
  foodLogs,
  progressCheckins,
  progressPhotos,
  setLogs,
  trainingDays,
  workoutDays,
  workoutLogs,
} from '@/db/schema';
import { goalsQuery } from '@/features/body/body-goals.repo';
import { addDays } from '@/features/body/weekly';
import { marksBetweenQuery } from '@/features/nutrition/day-marks.repo';
import { sessionRecordsFor } from '@/features/timeline/timeline.repo';
import { effortRules } from '@/features/training/effort-rules.repo';
import { dateFromKey } from '@/features/training/dates';
import { groupByExercise } from '@/features/training/stats.repo';
import { isLoadless, rateSessions, type RatedSession } from '@/features/training/strength';
import type { Locale } from '@/i18n';

import { periodRange, type HighlightSources, type Period } from './highlights';

/**
 * Highlights' reads for one period, synchronous and owner-scoped, each bounded
 * to the period in SQL — a year long gone never reads the years after it —
 * except records, which are read against each trained exercise's whole
 * history (`sessionRecordsFor`, the summary's and the timeline's rule).
 * Sessions are filed on the day they ENDED. The page reads this once on mount
 * and again on focus (`useFocusRead`): nothing here is written.
 */
export const highlightSources = (
  userId: string,
  period: Period,
  opts: { today: string; locale: Locale },
): HighlightSources & { names: ReadonlyMap<string, string> } => {
  const { from, to } = periodRange(period);
  const fromAt = dateFromKey(from);
  const toAt = dateFromKey(to);

  const sessions = db
    .select({
      id: workoutLogs.id,
      completedAt: workoutLogs.completedAt,
      durationSeconds: workoutLogs.durationSeconds,
      dayName: workoutDays.name,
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
        gte(workoutLogs.completedAt, fromAt),
        lt(workoutLogs.completedAt, toAt),
      ),
    )
    .groupBy(workoutLogs.id)
    .all();

  // The period's working sets per exercise: what the lift changes and the effort check read.
  const setRows = db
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
    .where(
      and(
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.status, 'completed'),
        eq(setLogs.isWarmup, false),
        gte(workoutLogs.completedAt, fromAt),
        lt(workoutLogs.completedAt, toAt),
      ),
    )
    .orderBy(
      asc(workoutLogs.startedAt),
      asc(workoutLogs.id),
      asc(setLogs.setNumber),
      asc(setLogs.createdAt),
    )
    .all();
  const grouped = groupByExercise(setRows);
  const byExercise = new Map<string, RatedSession[]>(
    [...grouped.sessions].map(([id, list]) => [id, rateSessions(list)]),
  );

  const media = db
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
        lt(progressCheckins.date, to),
      ),
    )
    .all();

  return {
    period,
    today: opts.today,
    sessions,
    records: sessionRecordsFor(
      userId,
      sessions.map((s) => s.id),
      opts.locale,
    ),
    byExercise,
    names: grouped.names,
    loadless: (id) => isLoadless(grouped.equipment.get(id)),
    rules: effortRules(userId),
    trainingDays: db
      .select({ date: trainingDays.date, status: trainingDays.status })
      .from(trainingDays)
      .where(
        and(
          eq(trainingDays.userId, userId),
          gte(trainingDays.date, from),
          lt(trainingDays.date, to),
        ),
      )
      .all(),
    weighIns: db
      .select({ date: bodyMetrics.date, weightKg: bodyMetrics.weightKg })
      .from(bodyMetrics)
      .where(
        and(eq(bodyMetrics.userId, userId), gte(bodyMetrics.date, from), lt(bodyMetrics.date, to)),
      )
      .all(),
    tape: db
      .select({
        date: bodyMeasurements.date,
        site: bodyMeasurements.site,
        valueCm: bodyMeasurements.valueCm,
      })
      .from(bodyMeasurements)
      .where(
        and(
          eq(bodyMeasurements.userId, userId),
          gte(bodyMeasurements.date, from),
          lt(bodyMeasurements.date, to),
        ),
      )
      .all(),
    goals: goalsQuery(userId).all(),
    checkins: db
      .select({ id: progressCheckins.id, date: progressCheckins.date })
      .from(progressCheckins)
      .where(
        and(
          eq(progressCheckins.userId, userId),
          gte(progressCheckins.date, from),
          lt(progressCheckins.date, to),
        ),
      )
      .all(),
    media,
    food: db
      .select({
        date: foodLogs.date,
        kcal: sql<number>`coalesce(sum(${foodLogs.kcal}), 0)`,
        proteinG: sql<number>`coalesce(sum(${foodLogs.proteinG}), 0)`,
        entries: sql<number>`count(${foodLogs.id})`,
      })
      .from(foodLogs)
      .where(and(eq(foodLogs.userId, userId), gte(foodLogs.date, from), lt(foodLogs.date, to)))
      .groupBy(foodLogs.date)
      .all(),
    marks: marksBetweenQuery(userId, from, addDays(to, -1)).all(),
  };
};
