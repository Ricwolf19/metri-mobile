import {
  and,
  count,
  desc,
  eq,
  getTableName,
  gte,
  isNotNull,
  lt,
  lte,
  ne,
  or,
  type SQL,
} from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

import { db } from '@/db/client';
import {
  bodyGoals,
  bodyMeasurements,
  bodyMetrics,
  foodLogs,
  progressPhotos,
  trainingDays,
  userPrograms,
  users,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
  workoutLogs,
} from '@/db/schema';
import { activeGoalQuery } from '@/features/body/body-goals.repo';
import { addDays } from '@/features/body/weekly';
import { marksByDate } from '@/features/nutrition/day-marks';
import { marksBetweenQuery } from '@/features/nutrition/day-marks.repo';
import { entriesBetweenQuery } from '@/features/nutrition/food-log.repo';
import { parsePeriod, periodRange } from '@/features/highlights/highlights';
import { dateFromKey, localDateKey } from '@/features/training/dates';
import { activeEnrollmentQuery } from '@/features/training/enroll';
import { loadedSets, muscleIndex } from '@/features/training/stats.repo';
import { dayStartMs } from '@/lib/date';

import { closedPeriodOn, UNDER_TRAINED_DAYS, type InboxInputs } from './rules';
import type { StartStep } from './start';

/**
 * What the inbox's rules read, in one synchronous pass over the tables the
 * app already keeps — the same reads its screens make (`loadedSets`,
 * `activeGoalQuery`, `entriesBetweenQuery`), and nothing written. Local only:
 * the inbox never leaves the phone.
 */

/** The day the lifter's newest finished session ended, or null with none. */
const lastSessionOn = (userId: string): string | null => {
  const [row] = db
    .select({ at: workoutLogs.completedAt })
    .from(workoutLogs)
    .where(
      and(
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.status, 'completed'),
        isNotNull(workoutLogs.completedAt),
      ),
    )
    .orderBy(desc(workoutLogs.completedAt))
    .limit(1)
    .all();
  return row?.at ? localDateKey(row.at) : null;
};

/**
 * The newest day up to `today` the lifter marked on the calendar themselves:
 * anything but an automatic miss (`isAutoMissed`: skipped with no reason and no
 * legacy skip log), which the calendar writes on its own and says nothing of
 * what the lifter did.
 */
const lastMarkOn = (userId: string, today: string): string | null =>
  db
    .select({ date: trainingDays.date })
    .from(trainingDays)
    .where(
      and(
        eq(trainingDays.userId, userId),
        lte(trainingDays.date, today),
        or(
          ne(trainingDays.status, 'skipped'),
          isNotNull(trainingDays.skipReason),
          isNotNull(trainingDays.workoutLogId),
        ),
      ),
    )
    .orderBy(desc(trainingDays.date))
    .limit(1)
    .all()[0]?.date ?? null;

/** The day of the newest reading with a weight (a tape-only day is not a weigh-in). */
const lastWeighInOn = (userId: string): string | null =>
  db
    .select({ date: bodyMetrics.date })
    .from(bodyMetrics)
    .where(and(eq(bodyMetrics.userId, userId), isNotNull(bodyMetrics.weightKg)))
    .orderBy(desc(bodyMetrics.date))
    .limit(1)
    .all()[0]?.date ?? null;

/** The exercises a phase (an enrolled routine) plans, each once. */
const phaseExerciseIds = (routineId: string | null): string[] =>
  routineId
    ? db
        .selectDistinct({ id: workoutDayExercises.exerciseId })
        .from(workoutDayExercises)
        .innerJoin(workoutDays, eq(workoutDays.id, workoutDayExercises.workoutDayId))
        .where(eq(workoutDays.routineId, routineId))
        .all()
        .map((r) => r.id)
    : [];

/**
 * A phase's prescription for one routine-relative week, as a session opens it
 * (`startWorkout`'s read: the slot joined to its week's config): each slot's
 * exercise and the sets planned, `setGroups` summed when the week has them,
 * else the flat scheme. A slot the week does not configure plans nothing here.
 */
const weekPlannedSets = (
  routineId: string | null,
  week: number,
): { exerciseId: string; sets: number }[] =>
  routineId
    ? db
        .select({
          exerciseId: workoutDayExercises.exerciseId,
          sets: weekConfigs.sets,
          setGroups: weekConfigs.setGroups,
        })
        .from(workoutDayExercises)
        .innerJoin(workoutDays, eq(workoutDays.id, workoutDayExercises.workoutDayId))
        .innerJoin(
          weekConfigs,
          and(
            eq(weekConfigs.workoutDayExerciseId, workoutDayExercises.id),
            eq(weekConfigs.weekNumber, week),
          ),
        )
        .where(eq(workoutDays.routineId, routineId))
        .all()
        .map(({ exerciseId, sets, setGroups }) => ({
          exerciseId,
          sets: setGroups?.length ? setGroups.reduce((n, g) => n + g.sets, 0) : sets,
        }))
    : [];

/**
 * The period a highlights note would offer today (`closedPeriodOn`) and how
 * many sessions the lifter finished in it: one bounded count, outside a
 * month's first week no read at all.
 */
const closedSessions = (userId: string, today: string): InboxInputs['closed'] => {
  const key = closedPeriodOn(today);
  const period = parsePeriod(key);
  if (!key || !period) return null;
  const { from, to } = periodRange(period);
  const [row] = db
    .select({ n: count() })
    .from(workoutLogs)
    .where(
      and(
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.status, 'completed'),
        gte(workoutLogs.completedAt, dateFromKey(from)),
        lt(workoutLogs.completedAt, dateFromKey(to)),
      ),
    )
    .all();
  return { key, sessions: row?.n ?? 0 };
};

/** Everything the rules need for `userId` on `today` ('YYYY-MM-DD'). */
export const inboxInputs = (userId: string, today: string): InboxInputs => {
  const [enrollment] = activeEnrollmentQuery(userId).all();
  const [goal] = activeGoalQuery(userId).all();
  return {
    today,
    program:
      enrollment?.status === 'active'
        ? {
            startedOn: localDateKey(enrollment.startedAt ?? enrollment.createdAt),
            weekdays: enrollment.trainingWeekdays ?? [],
            exerciseIds: phaseExerciseIds(enrollment.currentRoutineId),
            plannedSets: weekPlannedSets(enrollment.currentRoutineId, enrollment.currentWeek),
          }
        : null,
    lastSessionOn: lastSessionOn(userId),
    lastMarkOn: lastMarkOn(userId, today),
    sets: loadedSets(userId, new Date(dayStartMs(addDays(today, -UNDER_TRAINED_DAYS)))),
    index: muscleIndex(),
    phase: goal
      ? { startDate: goal.startDate, targetKcal: goal.targetKcal, proteinG: goal.proteinG }
      : null,
    food: entriesBetweenQuery(userId, addDays(today, -7), addDays(today, -1)).all(),
    marks: marksByDate(marksBetweenQuery(userId, addDays(today, -7), addDays(today, -1)).all()),
    lastWeighInOn: lastWeighInOn(userId),
    closed: closedSessions(userId, today),
  };
};

/** Whether `table` holds any row of `userId` (matching `extra`, when given). */
const hasRow = (
  table: SQLiteTable,
  userIdColumn: SQLiteColumn,
  userId: string,
  extra?: SQL,
): boolean =>
  db
    .select({ id: userIdColumn })
    .from(table)
    .where(extra ? and(eq(userIdColumn, userId), extra) : eq(userIdColumn, userId))
    .limit(1)
    .all().length > 0;

/** The profile holds what the targets and the calculators start from. */
const profileDone = (userId: string): boolean => {
  const [u] = db
    .select({ sex: users.sex, age: users.age, heightCm: users.heightCm, weightKg: users.weightKg })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
    .all();
  return !!u?.sex && (u.age ?? 0) > 0 && (u.heightCm ?? 0) > 0 && (u.weightKg ?? 0) > 0;
};

/**
 * Each first step against the rows that show it done, so a step checks itself
 * off however the lifter got there: any program ever started (a paused or
 * finished one too), a FINISHED session (one still open is not a first
 * workout), a weigh-in or a tape measurement, any phase (an ended one too), a
 * diary entry, a progress photo or clip.
 */
const STEP_DONE: Record<StartStep, (userId: string) => boolean> = {
  profile: profileDone,
  program: (userId) => hasRow(userPrograms, userPrograms.userId, userId),
  workout: (userId) => lastSessionOn(userId) != null,
  'weigh-in': (userId) =>
    hasRow(
      bodyMetrics,
      bodyMetrics.userId,
      userId,
      or(isNotNull(bodyMetrics.weightKg), isNotNull(bodyMetrics.bodyFatPct)),
    ) || hasRow(bodyMeasurements, bodyMeasurements.userId, userId),
  phase: (userId) => hasRow(bodyGoals, bodyGoals.userId, userId),
  food: (userId) => hasRow(foodLogs, foodLogs.userId, userId),
  photo: (userId) => hasRow(progressPhotos, progressPhotos.userId, userId),
};

/**
 * The tables each step reads: a write to one of them is when the step may have
 * been done (`useInboxRefresh` listens for them).
 */
export const STEP_TABLES: Record<StartStep, readonly string[]> = {
  profile: [getTableName(users)],
  program: [getTableName(userPrograms)],
  workout: [getTableName(workoutLogs)],
  'weigh-in': [getTableName(bodyMetrics), getTableName(bodyMeasurements)],
  phase: [getTableName(bodyGoals)],
  food: [getTableName(foodLogs)],
  photo: [getTableName(progressPhotos)],
};

/** The first steps `userId`'s data shows done: one `LIMIT 1` read each, nothing written. */
export const startedSteps = (userId: string): Set<StartStep> =>
  new Set((Object.keys(STEP_DONE) as StartStep[]).filter((step) => STEP_DONE[step](userId)));
