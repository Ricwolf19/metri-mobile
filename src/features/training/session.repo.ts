import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, ne, sql, type SQL } from 'drizzle-orm';

import { db } from '@/db/client';
import type { Locale } from '@/i18n';

import { exerciseDisplayName } from './labels';
import {
  exerciseSettings,
  exercises,
  routines,
  setLogs,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
  workoutLogs,
  type Exercise,
  type LoadDetail,
  type PlannedSlot,
  type Routine,
  type SetGroup,
  type SetLog,
  type SlotSwap,
  type SwapReason,
  type WeekConfig,
  type WorkoutDayExercise,
  type WorkoutLog,
} from '@/db/schema';
import { randomId } from '@/lib/crypto';

import { recordDeletion } from '@/features/sync/tombstones';

import { dayQuery, markTrainingDay, releaseTrainingDay } from './adherence.repo';
import { advanceUserProgram, rewindUserProgram } from './enroll';
import { defaultRestFor, legacyRestFor } from './exercise-rest';
import { FREE_SESSION_ID, FREE_SESSION_WEEK, isFreeSession } from './free-session';
import { setVolumeKg } from './load';
import { presetPhaseOrders } from './programs';
import { plannedSets } from './rest-summary';
import { sessionBadges } from './session-badges';
import { isReopened, recordedDurationSeconds, sessionEndAt, sessionFiling } from './session-end';
import { progressOf } from './progress';
import { BASELINE_SESSIONS, sessionRecord, type ExerciseRecord } from './records';
import {
  missedSetsOf,
  pickTopExercise,
  plannedSetCount,
  topSetOf,
  type SessionTop,
  type TopCandidate,
} from './session-report';
import { DEFAULT_REST } from './slot-draft';
import { bestStrength, isLoadless, rateSets, recordEstimate, type RatedSession } from './strength';
import { ratedSessionsOf } from './strength.repo';

/* ── Active session ──────────────────────────────────────────────────────── */

/** Live query of the active session — the UI reads it instead of a global store. */
export const activeWorkoutQuery = (userId: string) =>
  db
    .select()
    .from(workoutLogs)
    .where(and(eq(workoutLogs.userId, userId), eq(workoutLogs.status, 'in_progress')))
    .orderBy(desc(workoutLogs.startedAt));

export const getWorkout = (id: string): WorkoutLog | null => {
  const [row] = db.select().from(workoutLogs).where(eq(workoutLogs.id, id)).all();
  return row ?? null;
};

/** Live view of one session row: snapshot edits (swap, reorder) must re-render
 * the screen that is logging against it. */
export const workoutQuery = (id: string) =>
  db.select().from(workoutLogs).where(eq(workoutLogs.id, id)).limit(1);

/**
 * The week's prescription as concrete set groups: explicit `setGroups` win,
 * else the flat scheme, else a sane default for slots with no config. A flat
 * RPE or %1RM week carries its value as `rpe` / `percent1Rm` (additive JSON in
 * the snapshot): dropped, the session showed "8 reps" with no effort at all.
 */
const expandPrescription = (config: WeekConfig | null): SetGroup[] => {
  if (config?.setGroups?.length) return config.setGroups;
  if (config) {
    const value = config.toFailure ? null : config.intensityValue;
    return [
      {
        sets: config.sets,
        reps: config.reps,
        ...(config.repsMax != null ? { repsMax: config.repsMax } : {}),
        ...(config.rirMin != null ? { rirMin: config.rirMin } : {}),
        ...(config.rirMax != null ? { rirMax: config.rirMax } : {}),
        ...(config.toFailure ? { toFailure: true } : {}),
        ...(value != null && config.intensityType === 'rpe' ? { rpe: value } : {}),
        ...(value != null && config.intensityType === 'percentage' ? { percent1Rm: value } : {}),
      },
    ];
  }
  return [{ sets: 3, reps: 8 }];
};

/** The rest a session runs for a slot: the week's override wins over the slot
 * default. `propagateSlotMeta` re-resolves with this same rule. */
const resolveRest = (
  slot: Pick<WorkoutDayExercise, 'defaultRestSeconds'>,
  config: Pick<WeekConfig, 'restSeconds'> | null,
): number | null => config?.restSeconds ?? slot.defaultRestSeconds ?? null;

/**
 * Begin a session for a workout day at a routine-relative week. The week's
 * prescription is materialized into `plannedSnapshot` so the session renders
 * from one query and stays immune to program edits mid-week.
 */
export const startWorkout = (
  userId: string,
  userProgramId: string,
  workoutDayId: string,
  weekNumber: number,
  /** Snapshot names freeze in this language (caller's UI locale). */
  locale: Locale = 'en',
): WorkoutLog => {
  const plannedSnapshot: PlannedSlot[] = getSessionSlots(workoutDayId, weekNumber).map(
    ({ slot, exercise, config }) => {
      // A temporary swap opens this session on the variant and uses one of its
      // sessions up; the slot's own exercise stays as the original to swap back.
      const swap = slot.swap && slot.swap.sessionsLeft > 0 ? consumeSlotSwap(slot) : null;
      const shown = swap ? (getExerciseRow(swap.exerciseId) ?? exercise) : exercise;
      return {
        slotId: slot.id,
        exerciseId: shown.id,
        // Frozen at session start in the user's locale (snapshots never re-resolve).
        name: exerciseDisplayName(shown, locale),
        setGroups: expandPrescription(config),
        // A countdown swap rests as the exercise it opens on, not as the one it replaced.
        restSeconds:
          shown.id !== exercise.id
            ? exerciseRestSeconds(userId, shown.id)
            : resolveRest(slot, config),
        badges: slot.badges ?? [],
        alternativeExerciseIds: slot.alternativeExerciseIds ?? [],
        notes: slot.notes ?? null,
        ...(swap && shown.id !== exercise.id
          ? { originalExerciseId: exercise.id, swapReason: swap.reason }
          : {}),
      };
    },
  );

  const [row] = db
    .insert(workoutLogs)
    .values({
      id: randomId(),
      userId,
      userProgramId,
      workoutDayId,
      weekNumber,
      status: 'in_progress',
      plannedSnapshot,
    })
    .returning()
    .all();
  return row;
};

/**
 * Begin a FREE session (`free-session.ts`): tied to no program, it opens with
 * no exercises and the lifter adds them (`addSessionExercise`). Null while
 * another session is open: there is one in-progress session per lifter.
 */
export const startFreeSession = (userId: string): WorkoutLog | null => {
  if (!userId || activeWorkoutQuery(userId).all().length) return null;
  const [row] = db
    .insert(workoutLogs)
    .values({
      id: randomId(),
      userId,
      userProgramId: FREE_SESSION_ID,
      workoutDayId: FREE_SESSION_ID,
      weekNumber: FREE_SESSION_WEEK,
      status: 'in_progress',
      plannedSnapshot: [],
    })
    .returning()
    .all();
  return row;
};

/** Whether the lifter warmed up before the session; null re-asks. Asked once from the card at the top. */
export const setWarmupDone = (id: string, done: boolean | null): void => {
  db.update(workoutLogs)
    .set({ warmupDone: done, updatedAt: new Date() })
    .where(eq(workoutLogs.id, id))
    .run();
};

/**
 * Finish an open session: stamp it completed, ended at its last activity
 * rather than at the tap (`sessionEndAt` — a session forgotten open used to
 * count every hour), mark its day trained and move the program on. Every
 * finish path comes here: the last set, the header, the stale prompt.
 *
 * A REOPENED session (`isReopened`) finishes again on the day it was first
 * finished (`sessionFiling`), and its day keeps the mark it has. Its program
 * position is safe as it is: `advanceUserProgram` only moves a cursor week
 * that is complete, and the first finish already moved past this one.
 */
export const finishWorkout = (id: string, rating?: number, notes?: string): void => {
  const log = getWorkout(id);
  // Finished or abandoned already: a second call (a double tap, the stale
  // prompt racing the screen) must neither move the end nor re-mark the day.
  if (!log || log.status !== 'in_progress') return;
  const now = Date.now();
  const startedAt = log.startedAt.getTime();
  const [last] = db
    .select({ at: setLogs.createdAt })
    .from(setLogs)
    .where(eq(setLogs.workoutLogId, id))
    .orderBy(desc(setLogs.createdAt))
    .limit(1)
    .all();
  const firstFinishedAt = log.completedAt?.getTime() ?? null;
  const endAt = sessionEndAt({
    startedAt,
    lastActivityAt: last?.at.getTime() ?? null,
    now,
    firstFinishedAt,
  });
  const { completedAt, day } = sessionFiling({ endAt, firstFinishedAt });
  db.update(workoutLogs)
    .set({
      status: 'completed',
      completedAt: new Date(completedAt),
      durationSeconds: Math.max(0, Math.round((endAt - startedAt) / 1000)),
      // A re-finish keeps what the first one stored.
      rating: rating ?? log.rating ?? null,
      notes: notes ?? log.notes ?? null,
      updatedAt: new Date(now),
    })
    .where(eq(workoutLogs.id, id))
    .run();

  // A free session is off the plan: its day reads "other activity" (`active`,
  // neutral for the streak, never a make-up for a planned day), and only when
  // the day holds no mark yet — a program session that day stays "trained".
  // No program moves.
  if (isFreeSession(log)) {
    if (!dayQuery(log.userId, day).all().length) {
      markTrainingDay(log.userId, { date: day, status: 'active', workoutLogId: log.id });
    }
    return;
  }

  // Close the adherence loop: the session's day reads "trained". A re-finish
  // writes only a day left unmarked — a mark the lifter changed since is theirs.
  if (firstFinishedAt == null || !dayQuery(log.userId, day).all().length) {
    markTrainingDay(log.userId, {
      date: day,
      status: 'trained',
      workoutLogId: log.id,
      workoutDayId: log.workoutDayId,
    });
  }

  // Move the program forward when this finish completed the week.
  advanceUserProgram(log.userProgramId);
};

/**
 * "Back to session" from the summary of a session just finished: a COMPLETED
 * session of the owner opens again to add a set or fix one, its `completedAt`
 * kept as the mark of the first finish (`isReopened`). Nothing is undone — the
 * day keeps its mark, the program stays where the finish moved it, and
 * finishing again files it where it was (`finishWorkout`). Refused while
 * another session is open: there is one in-progress session per lifter.
 */
export const reopenWorkout = (id: string, userId: string): boolean => {
  const log = getWorkout(id);
  if (!log || log.userId !== userId || log.status !== 'completed' || !log.completedAt) return false;
  if (activeWorkoutQuery(userId).all().length) return false;
  db.update(workoutLogs)
    .set({ status: 'in_progress', updatedAt: new Date() })
    .where(eq(workoutLogs.id, id))
    .run();
  return true;
};

/** A session's WORKING sets in the order they were logged. */
export const workingSetsOf = (workoutLogId: string): SetLog[] =>
  db
    .select()
    .from(setLogs)
    .where(and(eq(setLogs.workoutLogId, workoutLogId), eq(setLogs.isWarmup, false)))
    .orderBy(asc(setLogs.createdAt), asc(setLogs.setNumber))
    .all();

/**
 * The previous COMPLETED session of the same split, before this one, with its
 * working sets — "vs last time". The same split is "Last training"'s
 * (`planPlace`): the split itself or a TWIN of it in the phase, holding
 * exactly the same exercises, the newest first — Foundations' phase 1 is one
 * session on three days, and comparing Wednesday's Session 2 with last week's
 * Session 2 skipped the Monday the card itself showed as last time. With no
 * such run, it is the latest one of a split that READS the same in this
 * enrollment (its name, or its slot when both are unnamed): the first week of
 * a phase compares with the phase before it.
 */
export const previousSplitSession = (
  log: Pick<WorkoutLog, 'id' | 'userId' | 'userProgramId' | 'workoutDayId' | 'startedAt'>,
): { log: WorkoutLog; sets: SetLog[] } | null => {
  // A free session has no split to have run before: nothing to compare it with.
  if (isFreeSession(log)) return null;
  const before = and(
    eq(workoutLogs.userId, log.userId),
    eq(workoutLogs.status, 'completed'),
    ne(workoutLogs.id, log.id),
    lt(workoutLogs.startedAt, log.startedAt),
  );
  const splitDayIds = planPlace(log)?.splitDayIds ?? [log.workoutDayId];
  const [same] = db
    .select()
    .from(workoutLogs)
    .where(and(before, inArray(workoutLogs.workoutDayId, splitDayIds)))
    .orderBy(desc(workoutLogs.startedAt))
    .limit(1)
    .all();
  const previous = same ?? namesakeSession(log, before);
  return previous ? { log: previous, sets: workingSetsOf(previous.id) } : null;
};

/** The latest earlier session, in the same enrollment, of a split named like this one. */
const namesakeSession = (
  log: Pick<WorkoutLog, 'userProgramId' | 'workoutDayId'>,
  before: ReturnType<typeof and>,
): WorkoutLog | null => {
  const [day] = db
    .select({ name: workoutDays.name, orderIndex: workoutDays.orderIndex })
    .from(workoutDays)
    .where(eq(workoutDays.id, log.workoutDayId))
    .all();
  if (!day) return null;
  // Unnamed splits read as their slot ("Split 2"): the same slot is the namesake.
  const sameName = day.name
    ? eq(workoutDays.name, day.name)
    : and(eq(workoutDays.name, ''), eq(workoutDays.orderIndex, day.orderIndex));
  const [row] = db
    .select({ log: workoutLogs })
    .from(workoutLogs)
    .innerJoin(workoutDays, eq(workoutDays.id, workoutLogs.workoutDayId))
    .where(and(before, eq(workoutLogs.userProgramId, log.userProgramId), sameName))
    .orderBy(desc(workoutLogs.startedAt))
    .limit(1)
    .all();
  return row?.log ?? null;
};

/**
 * Live query of the splits RESOLVED in a program week — completed, or skipped
 * on purpose — with which it was (the Train tab greys a done split and marks a
 * skipped one in the missed colour). Open and abandoned sessions resolve nothing.
 */
export const completedDaysQuery = (userProgramId: string, weekNumber: number) =>
  db
    .select({ dayId: workoutLogs.workoutDayId, status: workoutLogs.status })
    .from(workoutLogs)
    .where(
      and(
        eq(workoutLogs.userProgramId, userProgramId),
        eq(workoutLogs.weekNumber, weekNumber),
        inArray(workoutLogs.status, ['completed', 'skipped']),
      ),
    );

/** One exercise of a split as a session would open it that week. */
export type SplitPreviewRow = {
  exerciseId: string;
  name: string;
  /** The week's set groups, expanded the way `startWorkout` expands them. */
  groups: SetGroup[];
  /** The rest the session would run: the week's override, else the slot's. */
  restSeconds: number | null;
  /** The slot's cues as stored, retired ones dropped (render with `badgeLabel`). */
  badges: string[];
};

/**
 * What a split holds in a given week, to read — the Train tab's preview of a
 * split not up yet, and a program's quick view (any phase, any week). The same
 * expansion and rest rule as `startWorkout`, so what is read is what opens.
 */
export const splitPreview = (
  workoutDayId: string,
  weekNumber: number,
  locale: Locale,
): SplitPreviewRow[] =>
  getSessionSlots(workoutDayId, weekNumber).map(({ slot, exercise, config }) => ({
    exerciseId: exercise.id,
    name: exerciseDisplayName(exercise, locale),
    groups: expandPrescription(config),
    restSeconds: resolveRest(slot, config),
    badges: sessionBadges(slot.badges),
  }));

const deleteSetsOf = (workoutLogId: string): void => {
  const setIds = db
    .select({ id: setLogs.id })
    .from(setLogs)
    .where(eq(setLogs.workoutLogId, workoutLogId))
    .all()
    .map((r) => r.id);
  db.delete(setLogs).where(eq(setLogs.workoutLogId, workoutLogId)).run();
  recordDeletion('set_logs', setIds);
};

/** Discard a session and its sets (used to cancel a started-by-mistake workout). */
export const abandonWorkout = (id: string): void => {
  // A reopened session was complete: abandoning it would delete every set it
  // has (`closeSession` refuses first; this holds for any other caller).
  const log = getWorkout(id);
  if (!log || isReopened(log)) return;
  deleteSetsOf(id);
  db.update(workoutLogs)
    .set({ status: 'abandoned', updatedAt: new Date() })
    .where(eq(workoutLogs.id, id))
    .run();
};

/**
 * Hard-delete a session and everything it recorded, then undo what finishing
 * it did: the day it marked trained is released and the program rewinds if
 * that week is no longer complete. Returns whether the program moved back, so
 * the caller can re-sync reminders for a schedule that may have changed.
 */
export const deleteWorkout = (id: string): boolean => {
  const log = getWorkout(id);
  if (!log) return false;
  deleteSetsOf(id);
  db.delete(workoutLogs).where(eq(workoutLogs.id, id)).run();
  recordDeletion('workout_logs', id);
  releaseTrainingDay(log.userId, id);

  // A skip resolved the week like a finished session did, so its deletion rewinds too.
  if (log.status !== 'completed' && log.status !== 'skipped') return false;
  const [day] = db
    .select({ routineId: workoutDays.routineId })
    .from(workoutDays)
    .where(eq(workoutDays.id, log.workoutDayId))
    .all();
  return day ? rewindUserProgram(log.userProgramId, day.routineId, log.weekNumber) : false;
};

/** Live query of a program's finished sessions, newest first, with their working-set totals.
 * `skipped` logs stay out: they are a cursor record, not a session, and the day sheet is their undo surface. */
export const programSessionsQuery = (userProgramId: string) =>
  db
    .select({
      id: workoutLogs.id,
      workoutDayId: workoutLogs.workoutDayId,
      weekNumber: workoutLogs.weekNumber,
      completedAt: workoutLogs.completedAt,
      durationSeconds: workoutLogs.durationSeconds,
      routineId: workoutDays.routineId,
      dayName: workoutDays.name,
      dayOrder: workoutDays.orderIndex,
      setCount: sql<number>`count(${setLogs.id})`,
      // The typed number IS the total for a bar or a stack; only two dumbbells
      // double it (`load.ts` `setVolumeKg`, in SQL for the live aggregate).
      volumeKg: sql<number>`coalesce(sum(${setLogs.weightKg} * ${setLogs.reps} * coalesce(json_extract(${setLogs.load}, '$.hands'), 1)), 0)`,
    })
    .from(workoutLogs)
    .leftJoin(workoutDays, eq(workoutDays.id, workoutLogs.workoutDayId))
    .leftJoin(setLogs, and(eq(setLogs.workoutLogId, workoutLogs.id), eq(setLogs.isWarmup, false)))
    .where(and(eq(workoutLogs.userProgramId, userProgramId), eq(workoutLogs.status, 'completed')))
    .groupBy(workoutLogs.id)
    .orderBy(desc(workoutLogs.completedAt));

/**
 * Live query of the lifter's finished FREE sessions, newest first, in
 * `programSessionsQuery`'s shape (no split, no phase): the history lists them
 * under a heading of their own.
 */
export const freeSessionsQuery = (userId: string) =>
  db
    .select({
      id: workoutLogs.id,
      workoutDayId: workoutLogs.workoutDayId,
      weekNumber: workoutLogs.weekNumber,
      completedAt: workoutLogs.completedAt,
      durationSeconds: workoutLogs.durationSeconds,
      routineId: sql<string | null>`null`,
      dayName: sql<string | null>`null`,
      dayOrder: sql<number | null>`null`,
      setCount: sql<number>`count(${setLogs.id})`,
      volumeKg: sql<number>`coalesce(sum(${setLogs.weightKg} * ${setLogs.reps} * coalesce(json_extract(${setLogs.load}, '$.hands'), 1)), 0)`,
    })
    .from(workoutLogs)
    .leftJoin(setLogs, and(eq(setLogs.workoutLogId, workoutLogs.id), eq(setLogs.isWarmup, false)))
    .where(
      and(
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.userProgramId, FREE_SESSION_ID),
        eq(workoutLogs.status, 'completed'),
      ),
    )
    .groupBy(workoutLogs.id)
    .orderBy(desc(workoutLogs.completedAt));

export type ProgramSession = Awaited<
  ReturnType<ReturnType<typeof programSessionsQuery>['all']>
>[number];

/* ── Session exercises (slot + exercise + this week's prescription) ────────── */

type SessionSlot = {
  slot: WorkoutDayExercise;
  exercise: Exercise;
  config: WeekConfig | null;
};

const getSessionSlots = (workoutDayId: string, weekNumber: number): SessionSlot[] =>
  db
    .select({ slot: workoutDayExercises, exercise: exercises, config: weekConfigs })
    .from(workoutDayExercises)
    .innerJoin(exercises, eq(exercises.id, workoutDayExercises.exerciseId))
    .leftJoin(
      weekConfigs,
      and(
        eq(weekConfigs.workoutDayExerciseId, workoutDayExercises.id),
        eq(weekConfigs.weekNumber, weekNumber),
      ),
    )
    .where(eq(workoutDayExercises.workoutDayId, workoutDayId))
    .orderBy(asc(workoutDayExercises.orderIndex))
    .all();

/* ── Set logging ───────────────────────────────────────────────────────────── */

/** Live query of the sets logged in a session, oldest-first. */
export const setLogsQuery = (workoutLogId: string) =>
  db
    .select()
    .from(setLogs)
    .where(eq(setLogs.workoutLogId, workoutLogId))
    .orderBy(asc(setLogs.createdAt));

export type LogSetInput = {
  workoutLogId: string;
  exerciseId: string;
  weightKg: number;
  reps: number;
  rpe?: number | null;
  rir?: number | null;
  isWarmup?: boolean;
  isFailure?: boolean;
  restBeforeSeconds?: number | null;
  load?: LoadDetail | null;
};

/** Append a set; the set number is derived from the sets already logged for it. */
export const logSet = (input: LogSetInput): SetLog => {
  const prior = db
    .select()
    .from(setLogs)
    .where(
      and(eq(setLogs.workoutLogId, input.workoutLogId), eq(setLogs.exerciseId, input.exerciseId)),
    )
    .all();
  const [row] = db
    .insert(setLogs)
    .values({
      id: randomId(),
      workoutLogId: input.workoutLogId,
      exerciseId: input.exerciseId,
      setNumber: prior.length + 1,
      weightKg: input.weightKg,
      reps: input.reps,
      rpe: input.rpe ?? null,
      rir: input.rir ?? null,
      isWarmup: input.isWarmup ?? false,
      isFailure: input.isFailure ?? false,
      restBeforeSeconds: input.restBeforeSeconds ?? null,
      load: input.load ?? null,
    })
    .returning()
    .all();
  return row;
};

export type SetPatch = Pick<SetLog, 'weightKg' | 'reps' | 'load' | 'rir' | 'isFailure'>;

/** Rewrite a logged set in place — a correction, not a new set: no renumbering, no rest. */
export const updateSet = (id: string, patch: SetPatch): void => {
  db.update(setLogs)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(setLogs.id, id))
    .run();
};

/** Deleting a middle set closes the gap: `set_number` stays 1..n per (log, exercise). */
export const deleteSet = (id: string): void => {
  const [row] = db.select().from(setLogs).where(eq(setLogs.id, id)).all();
  db.delete(setLogs).where(eq(setLogs.id, id)).run();
  recordDeletion('set_logs', id);
  if (row) renumberSets(row.workoutLogId, row.exerciseId);
};

const renumberSets = (workoutLogId: string, exerciseId: string): void => {
  const rows = db
    .select({ id: setLogs.id, setNumber: setLogs.setNumber })
    .from(setLogs)
    .where(and(eq(setLogs.workoutLogId, workoutLogId), eq(setLogs.exerciseId, exerciseId)))
    .orderBy(asc(setLogs.createdAt), asc(setLogs.setNumber))
    .all();
  const now = new Date();
  rows.forEach((r, i) => {
    if (r.setNumber === i + 1) return;
    db.update(setLogs)
      .set({ setNumber: i + 1, updatedAt: now })
      .where(eq(setLogs.id, r.id))
      .run();
  });
};

export type PreviousSession = {
  logId: string;
  finishedAt: Date;
  sets: SetLog[];
  /**
   * These sets were trained under another enrollment — another plan, or an
   * earlier run of this one: the chips say "another program" and name no
   * phase, since that plan's "Phase 3" would read as this one's.
   */
  otherProgram: boolean;
  /**
   * The phase of THIS enrollment these sets were trained in when it is not the
   * session's own — the chips name it ("Last training · Phase 1",
   * `routineDisplayName`). Null from the session's own phase, from another
   * program (`otherProgram`), and once the split they were logged on is gone
   * (a phase deleted, or a plan an older build ended — it took its tree along):
   * nothing is left to name.
   */
  otherPhase: Pick<Routine, 'name' | 'orderIndex'> | null;
};

/**
 * Where a session sits in its plan, as "Last training" ranks what came
 * before: every split of its phase in its enrollment and, among them, its own
 * split and the twins that repeat it. A phase is a routine, or the routines a
 * preset builds one phase out of (`presetPhaseOrders`: Foundations' phase 3 is
 * a routine per week). A twin holds EXACTLY the same exercises, the pairing
 * `reorderSplitFromNowOn` uses too: Foundations' phase 1 is one session on
 * three days, and phase 3's "Side A (2nd)" — like every week's "Side A" —
 * repeats Side A, so the newest of them is the last time on that split.
 */
type PlanPlace = {
  phaseDayIds: string[];
  splitDayIds: string[];
  /** The plan has another phase to tell apart; a single-phase plan ranks nothing. */
  ranked: boolean;
};

/** The routines of one copy — an enrollment's, or the template's own when null. */
const sameCopy = (userProgramId: string | null): SQL =>
  userProgramId == null
    ? isNull(routines.userProgramId)
    : eq(routines.userProgramId, userProgramId);

/** What a split plans as one key: a twin holds exactly the same exercises, in any order. */
const planKey = (exerciseIds: readonly string[]): string => [...exerciseIds].sort().join('|');

/**
 * The routines that make ONE phase with `routineId`: itself and, where a
 * preset builds a phase out of several (`presetPhaseOrders`: Foundations'
 * phase 3 is a routine per week), the others of the same copy — matched by
 * the template's `program_id` and `order_index`, which a copy keeps. "Last
 * training", a swap beyond today and a reorder kept from now on all reach the
 * phase through here: stopping at the routine stopped them at the week.
 * Unknown routine: just itself.
 */
export const phaseRoutineIds = (routineId: string): string[] => {
  const [here] = db
    .select({
      id: routines.id,
      programId: routines.programId,
      orderIndex: routines.orderIndex,
      userProgramId: routines.userProgramId,
    })
    .from(routines)
    .where(eq(routines.id, routineId))
    .all();
  const orders = here ? presetPhaseOrders(here.programId, here.orderIndex) : null;
  if (!here || !orders) return [routineId];
  const others = db
    .select({ id: routines.id })
    .from(routines)
    .where(
      and(
        eq(routines.programId, here.programId),
        // The same copy (or the template itself): two enrollments never share a phase.
        sameCopy(here.userProgramId),
        inArray(routines.orderIndex, orders),
        ne(routines.id, here.id),
      ),
    )
    .orderBy(asc(routines.orderIndex))
    .all();
  return [here.id, ...others.map((r) => r.id)];
};

const planPlace = (log: Pick<WorkoutLog, 'userProgramId' | 'workoutDayId'>): PlanPlace | null => {
  const [here] = db
    .select({ routineId: workoutDays.routineId })
    .from(workoutDays)
    .innerJoin(routines, eq(routines.id, workoutDays.routineId))
    .where(eq(workoutDays.id, log.workoutDayId))
    .all();
  if (!here) return null;
  const phase = phaseRoutineIds(here.routineId);
  // The log's enrollment: every routine of its copy carries the enrollment's id.
  const plan = db
    .select({ id: routines.id })
    .from(routines)
    .where(eq(routines.userProgramId, log.userProgramId))
    .all();
  // Each split of the phase with what it plans (a split with no slot plans nothing).
  const rows = db
    .select({ dayId: workoutDays.id, exerciseId: workoutDayExercises.exerciseId })
    .from(workoutDays)
    .leftJoin(workoutDayExercises, eq(workoutDayExercises.workoutDayId, workoutDays.id))
    .where(inArray(workoutDays.routineId, phase))
    .all();
  const plans = new Map<string, string[]>();
  for (const r of rows) {
    const list = plans.get(r.dayId) ?? [];
    plans.set(r.dayId, r.exerciseId ? [...list, r.exerciseId] : list);
  }
  const exercisesOf = (dayId: string) => planKey(plans.get(dayId) ?? []);
  const mine = exercisesOf(log.workoutDayId);
  const phaseDayIds = [...plans.keys()];
  return {
    phaseDayIds,
    splitDayIds: phaseDayIds.filter((id) => id === log.workoutDayId || exercisesOf(id) === mine),
    ranked: plan.some((r) => !phase.includes(r.id)),
  };
};

type PriorSession = Pick<
  WorkoutLog,
  'id' | 'userProgramId' | 'workoutDayId' | 'completedAt' | 'startedAt'
>;

/** The lifter's newest COMPLETED session with a working set of the exercise, within `where`. */
const latestSessionWith = (
  userId: string,
  exerciseId: string,
  where: SQL | undefined,
): PriorSession | null =>
  db
    .select({
      id: workoutLogs.id,
      userProgramId: workoutLogs.userProgramId,
      workoutDayId: workoutLogs.workoutDayId,
      completedAt: workoutLogs.completedAt,
      startedAt: workoutLogs.startedAt,
    })
    .from(workoutLogs)
    .innerJoin(setLogs, eq(setLogs.workoutLogId, workoutLogs.id))
    .where(
      and(
        // The lifter's own history only: sync can hold another account's rows.
        eq(workoutLogs.userId, userId),
        eq(workoutLogs.status, 'completed'),
        eq(setLogs.exerciseId, exerciseId),
        eq(setLogs.isWarmup, false),
        where,
      ),
    )
    .orderBy(desc(workoutLogs.completedAt), desc(workoutLogs.startedAt))
    .limit(1)
    .all()[0] ?? null;

/** The phase a split sits in, as `routineDisplayName` reads it; null once the split is gone. */
const phaseOfDay = (dayId: string): Pick<Routine, 'name' | 'orderIndex'> | null =>
  db
    .select({ name: routines.name, orderIndex: routines.orderIndex })
    .from(workoutDays)
    .innerJoin(routines, eq(routines.id, workoutDays.routineId))
    .where(eq(workoutDays.id, dayId))
    .all()[0] ?? null;

/**
 * The previous performance of each exercise a session plans: what the card
 * shows as "Last training", what seeds its set 1 and what the notification's
 * next set names — one source for the three. It is the lifter's newest
 * COMPLETED session with a working set of the exercise, ranked by where it
 * sat (`planPlace`): the session's own split in its phase first (last week's
 * Side A bench, for Side A), then any split of the phase, then anywhere — so
 * the first week of a phase reads the phase before it, and the chips say which
 * (`otherPhase`) — or that the sets come from another program (`otherProgram`).
 * A single-phase plan, or a session whose split is gone, reads anywhere. The
 * sets come in order, warm-ups out (`set_number` counts them). The open
 * session is excluded by status, so its own sets never feed back.
 * Keyed by exercise; one never trained has no entry.
 */
export const previousSessionSets = (
  log: Pick<WorkoutLog, 'userId' | 'userProgramId' | 'workoutDayId'>,
  exerciseIds: readonly string[],
): Map<string, PreviousSession> => {
  const place = planPlace(log);
  // A free session is logged, never continued from (owner's request, 2026-12-21):
  // a program's session never reads one back. A free session reads anything.
  const anywhere = isFreeSession(log) ? undefined : ne(workoutLogs.userProgramId, FREE_SESSION_ID);
  const tiers: (SQL | undefined)[] = place?.ranked
    ? [
        inArray(workoutLogs.workoutDayId, place.splitDayIds),
        inArray(workoutLogs.workoutDayId, place.phaseDayIds),
        anywhere,
      ]
    : [anywhere];
  const found = new Map<string, PreviousSession>();
  for (const exerciseId of new Set(exerciseIds)) {
    // The first tier holding one wins; the later ones are never queried.
    const prior = tiers.reduce<PriorSession | null>(
      (hit, tier) => hit ?? latestSessionWith(log.userId, exerciseId, tier),
      null,
    );
    if (!prior) continue;
    const sets = db
      .select()
      .from(setLogs)
      .where(
        and(
          eq(setLogs.workoutLogId, prior.id),
          eq(setLogs.exerciseId, exerciseId),
          eq(setLogs.isWarmup, false),
        ),
      )
      .orderBy(asc(setLogs.setNumber))
      .all();
    const otherProgram = prior.userProgramId !== log.userProgramId;
    found.set(exerciseId, {
      logId: prior.id,
      finishedAt: prior.completedAt ?? prior.startedAt,
      sets,
      otherProgram,
      otherPhase:
        otherProgram || place?.phaseDayIds.includes(prior.workoutDayId)
          ? null
          : phaseOfDay(prior.workoutDayId),
    });
  }
  return found;
};

const getExerciseRow = (id: string): Exercise | null =>
  db.select().from(exercises).where(eq(exercises.id, id)).all()[0] ?? null;

/** Whether a split already plans this exercise. */
export const dayPlans = (workoutDayId: string, exerciseId: string): boolean =>
  db
    .select({ id: workoutDayExercises.id })
    .from(workoutDayExercises)
    .where(
      and(
        eq(workoutDayExercises.workoutDayId, workoutDayId),
        eq(workoutDayExercises.exerciseId, exerciseId),
      ),
    )
    .limit(1)
    .all().length > 0;

/**
 * The same planned exercise on the OTHER splits of the slot's phase: a full
 * body A/B/C repeats its exercises, and a swap "from now on" made on A must
 * not come back on B. The phase is `phaseRoutineIds`'s, so Foundations'
 * weekly phase-3 routines are one: a swap made in week 1 reaches weeks 2–4.
 * Matched by exercise and by occurrence within the day (the second lat
 * pulldown of B pairs with the second of B's twin, never the first — they
 * carry different grips).
 */
const siblingSlots = (slot: WorkoutDayExercise): WorkoutDayExercise[] => {
  const [day] = db
    .select({ routineId: workoutDays.routineId })
    .from(workoutDays)
    .where(eq(workoutDays.id, slot.workoutDayId))
    .all();
  if (!day) return [];
  const rows = db
    .select({ slot: workoutDayExercises })
    .from(workoutDayExercises)
    .innerJoin(workoutDays, eq(workoutDays.id, workoutDayExercises.workoutDayId))
    .where(
      and(
        inArray(workoutDays.routineId, phaseRoutineIds(day.routineId)),
        eq(workoutDayExercises.exerciseId, slot.exerciseId),
      ),
    )
    .orderBy(asc(workoutDayExercises.orderIndex))
    .all()
    .map((r) => r.slot);
  const occurrence = (s: WorkoutDayExercise) =>
    rows.filter((r) => r.workoutDayId === s.workoutDayId).indexOf(s);
  const mine = rows.findIndex((r) => r.id === slot.id);
  if (mine < 0) return [];
  const nth = occurrence(rows[mine]);
  return rows.filter((r) => r.workoutDayId !== slot.workoutDayId && occurrence(r) === nth);
};

/**
 * Spend one session of a temporary swap; the column clears on the last one.
 * The count is shared with the twin slots it was written to (`applySwap`):
 * "the next two sessions" means two sessions with that exercise, whichever
 * split they fall on.
 */
const consumeSlotSwap = (slot: WorkoutDayExercise): SlotSwap | null => {
  const swap = slot.swap;
  if (!swap) return null;
  const left = swap.sessionsLeft - 1;
  const twins = siblingSlots(slot).filter(
    (s) => s.swap?.exerciseId === swap.exerciseId && s.swap.reason === swap.reason,
  );
  for (const id of [slot.id, ...twins.map((s) => s.id)]) {
    db.update(workoutDayExercises)
      .set({ swap: left > 0 ? { ...swap, sessionsLeft: left } : null, updatedAt: new Date() })
      .where(eq(workoutDayExercises.id, id))
      .run();
  }
  return swap;
};

/** Rewrite one slot of a session's snapshot; no-op when the log or slot is unknown. */
const patchSnapshotSlot = (
  logId: string,
  slotId: string,
  patch: (slot: PlannedSlot) => PlannedSlot,
): void => {
  const log = getWorkout(logId);
  if (!log?.plannedSnapshot?.some((p) => p.slotId === slotId)) return;
  db.update(workoutLogs)
    .set({
      plannedSnapshot: log.plannedSnapshot.map((p) => (p.slotId === slotId ? patch(p) : p)),
      updatedAt: new Date(),
    })
    .where(eq(workoutLogs.id, logId))
    .run();
};

/**
 * The snapshot entry for one slot of the plan at a week — the same
 * materialisation `startWorkout` does, for a slot written after the session
 * began (an exercise added mid-session and kept in the split).
 */
export const plannedSlotFor = (
  slotId: string,
  weekNumber: number,
  locale: Locale,
): PlannedSlot | null => {
  const [row] = db
    .select({ slot: workoutDayExercises, exercise: exercises })
    .from(workoutDayExercises)
    .innerJoin(exercises, eq(exercises.id, workoutDayExercises.exerciseId))
    .where(eq(workoutDayExercises.id, slotId))
    .all();
  if (!row) return null;
  const config = weekConfigFor(slotId, weekNumber);
  return {
    slotId,
    exerciseId: row.exercise.id,
    name: exerciseDisplayName(row.exercise, locale),
    setGroups: expandPrescription(config),
    restSeconds: resolveRest(row.slot, config),
    badges: row.slot.badges ?? [],
    alternativeExerciseIds: row.slot.alternativeExerciseIds ?? [],
    notes: row.slot.notes ?? null,
  };
};

/** Append a slot to a live session's snapshot (it lands last in the strip's active part). */
export const appendSnapshotSlot = (logId: string, slot: PlannedSlot): void => {
  const log = getWorkout(logId);
  if (!log) return;
  db.update(workoutLogs)
    .set({ plannedSnapshot: [...(log.plannedSnapshot ?? []), slot], updatedAt: new Date() })
    .where(eq(workoutLogs.id, logId))
    .run();
};

/**
 * What an exercise rests at when nobody set a rest for it: its catalog entry
 * (`CATALOG_REST_SECONDS`), else what a custom exercise trains calls for.
 */
export const catalogRestSeconds = (exerciseId: string): number => {
  const exercise = getExerciseRow(exerciseId);
  return exercise ? defaultRestFor(exercise) : DEFAULT_REST;
};

/**
 * What builds before the catalog table seeded a slot with when nobody set a
 * rest (`legacyRestFor`) — the second value settings propagation reads as
 * untouched. Equals `catalogRestSeconds` for a custom exercise.
 */
export const legacyRestSeconds = (exerciseId: string): number => {
  const exercise = getExerciseRow(exerciseId);
  return exercise ? legacyRestFor(exercise) : DEFAULT_REST;
};

/**
 * How long an exercise rests away from a slot that plans it: the lifter's own
 * default for it (`exercise_settings`), else `catalogRestSeconds`'s answer.
 * Reads the table here rather than through `getExerciseSetting`, whose module
 * imports this one.
 */
export const exerciseRestSeconds = (userId: string, exerciseId: string): number => {
  const [setting] = db
    .select({ restSeconds: exerciseSettings.restSeconds })
    .from(exerciseSettings)
    .where(and(eq(exerciseSettings.userId, userId), eq(exerciseSettings.exerciseId, exerciseId)))
    .all();
  if (setting?.restSeconds != null) return setting.restSeconds;
  const exercise = getExerciseRow(exerciseId);
  // An id the catalog no longer knows rests at the plain default.
  return exercise ? defaultRestFor(exercise) : DEFAULT_REST;
};

/** The rest of an exercise landing on a slot: the plan's own, swapping back to it; else its own. */
const restOnSlot = (log: WorkoutLog, slotId: string, exerciseId: string): number => {
  const [slot] = db
    .select()
    .from(workoutDayExercises)
    .where(eq(workoutDayExercises.id, slotId))
    .all();
  const planned =
    slot?.exerciseId === exerciseId
      ? resolveRest(slot, weekConfigFor(slotId, log.weekNumber))
      : null;
  return planned ?? exerciseRestSeconds(log.userId, exerciseId);
};

/** Swap a snapshot slot to an alternative exercise for THIS session only; its timer follows. */
export const swapSnapshotExercise = (
  logId: string,
  slotId: string,
  exerciseId: string,
  exerciseName: string,
  reason?: SwapReason,
): void => {
  const log = getWorkout(logId);
  if (!log) return;
  const restSeconds = restOnSlot(log, slotId, exerciseId);
  patchSnapshotSlot(logId, slotId, (p) => ({
    ...p,
    originalExerciseId: p.originalExerciseId ?? p.exerciseId,
    exerciseId,
    name: exerciseName,
    restSeconds,
    ...(reason ? { swapReason: reason } : {}),
  }));
};

export type SwapScope =
  { kind: 'session' } | { kind: 'sessions'; count: number } | { kind: 'cycle' };

/**
 * A swap with a scope. The session's snapshot always changes; beyond it, the
 * enrolled slot — and the same exercise on the phase's other splits
 * (`siblingSlots`) — either counts down the next sessions (`swap` column) or
 * is rewritten for the rest of the cycle, keeping the planned exercise among
 * its alternatives so it can be swapped back. Template slots are never touched.
 */
export const applySwap = (input: {
  logId: string;
  slotId: string;
  exerciseId: string;
  exerciseName: string;
  reason: SwapReason;
  scope: SwapScope;
}): void => {
  const { logId, slotId, exerciseId, exerciseName, reason, scope } = input;
  swapSnapshotExercise(logId, slotId, exerciseId, exerciseName, reason);
  const log = getWorkout(logId);
  const slot = db
    .select()
    .from(workoutDayExercises)
    .where(eq(workoutDayExercises.id, slotId))
    .all()[0];
  // Enrolled, never a template: the slot sits on the day this session was
  // started from, and a session only ever starts from an enrolled copy. Not
  // `slot.userProgramId` — copies enrolled before that column existed carry
  // NULL there, and the swap silently went nowhere; it is backfilled here.
  if (!log || !slot || slot.workoutDayId !== log.workoutDayId) return;
  const userProgramId = slot.userProgramId ?? log.userProgramId;
  // Beyond today the swap follows the exercise onto the phase's other splits:
  // the same exercise on a twin day is the same decision. A twin that already
  // plans the new exercise keeps its slot, or the swap would repeat it there.
  const targets = [
    slot,
    ...siblingSlots(slot).filter((twin) => !dayPlans(twin.workoutDayId, exerciseId)),
  ];
  if (scope.kind === 'sessions' && scope.count > 1) {
    for (const target of targets) {
      db.update(workoutDayExercises)
        .set({
          swap: { exerciseId, sessionsLeft: scope.count - 1, reason },
          userProgramId: target.userProgramId ?? userProgramId,
          updatedAt: new Date(),
        })
        .where(eq(workoutDayExercises.id, target.id))
        .run();
    }
  } else if (scope.kind === 'cycle' && slot.exerciseId !== exerciseId) {
    swapSlotsTo(targets, exerciseId, log.userId, userProgramId);
  }
};

/**
 * Rewrite enrolled slots to another exercise for the rest of the cycle: the
 * swap's longest scope, and a problem's adaptation of the program
 * (`injuries/adapt.repo.ts`). The exercise that leaves joins the slot's
 * alternatives (to swap back), a countdown clears, the rest follows the new
 * exercise and a week's rest override, written for the one that left, is
 * dropped. `userProgramId` backfills a copy enrolled before that column.
 */
export const swapSlotsTo = (
  targets: readonly WorkoutDayExercise[],
  exerciseId: string,
  userId: string,
  userProgramId: string,
): void => {
  const restSeconds = exerciseRestSeconds(userId, exerciseId);
  const now = new Date();
  for (const target of targets) {
    const alternatives = [...(target.alternativeExerciseIds ?? []), target.exerciseId].filter(
      (id, i, all) => id !== exerciseId && all.indexOf(id) === i,
    );
    db.update(workoutDayExercises)
      .set({
        exerciseId,
        alternativeExerciseIds: alternatives,
        swap: null,
        defaultRestSeconds: restSeconds,
        userProgramId: target.userProgramId ?? userProgramId,
        updatedAt: now,
      })
      .where(eq(workoutDayExercises.id, target.id))
      .run();
    // A week's rest override wins over the slot default, and it was written
    // for the exercise that just left. Only rows holding one are stamped:
    // `updatedAt` is what sync pushes.
    db.update(weekConfigs)
      .set({ restSeconds: null, updatedAt: now })
      .where(
        and(eq(weekConfigs.workoutDayExerciseId, target.id), isNotNull(weekConfigs.restSeconds)),
      )
      .run();
  }
};

/**
 * The lifter held "Do it anyway" on the injury warning (`useInjuryWarning`): the
 * session stops asking before this exercise's sets. Tied to the exercise on
 * the slot, so a swap to another locked one asks again.
 */
export const overrideSnapshotLock = (logId: string, slotId: string, exerciseId: string): void =>
  patchSnapshotSlot(logId, slotId, (p) => ({ ...p, lockOverride: { at: Date.now(), exerciseId } }));

/** Skip (or restore) a whole exercise this session: its planned sets count as missed. */
export const skipSnapshotExercise = (logId: string, slotId: string, skipped: boolean): void =>
  patchSnapshotSlot(logId, slotId, ({ skipped: _was, ...p }) =>
    skipped ? { ...p, skipped: { at: Date.now() } } : p,
  );

/** Skip (or restore) one planned row of an exercise this session. */
export const skipSnapshotSet = (
  logId: string,
  slotId: string,
  index: number,
  skipped: boolean,
): void =>
  patchSnapshotSlot(logId, slotId, (p) => {
    const rest = (p.skippedSets ?? []).filter((i) => i !== index);
    const next = skipped ? [...rest, index].sort((a, b) => a - b) : rest;
    const { skippedSets: _old, ...base } = p;
    return next.length ? { ...base, skippedSets: next } : base;
  });

/**
 * Planned rows still open become skipped, so the session records "these sets
 * were missed", not a plan that had been shorter: every exercise when it
 * closes, or one exercise when the lifter moves on from it (`slotId`).
 */
export const markRemainingSkipped = (logId: string, slotId?: string): void => {
  const log = getWorkout(logId);
  if (!log?.plannedSnapshot) return;
  const working = db
    .select({ exerciseId: setLogs.exerciseId })
    .from(setLogs)
    .where(and(eq(setLogs.workoutLogId, logId), eq(setLogs.isWarmup, false)))
    .all();
  const doneFor = (exerciseId: string) => working.filter((s) => s.exerciseId === exerciseId).length;
  const next = log.plannedSnapshot.map((p) => {
    if (p.skipped || (slotId && p.slotId !== slotId)) return p;
    const total = plannedSets(p);
    const done = doneFor(p.exerciseId);
    const already = new Set(p.skippedSets ?? []);
    // Logged sets fill the open ordinals in order; whatever is left is missed.
    const open: number[] = [];
    let filled = 0;
    for (let i = 0; i < total; i++) {
      if (already.has(i)) continue;
      if (filled < done) filled += 1;
      else open.push(i);
    }
    if (!open.length) return p;
    return { ...p, skippedSets: [...already, ...open].sort((a, b) => a - b) };
  });
  db.update(workoutLogs)
    .set({ plannedSnapshot: next, updatedAt: new Date() })
    .where(eq(workoutLogs.id, logId))
    .run();
};

/**
 * Push slot meta edits (badges, note, rest) into every in-progress session
 * whose snapshot contains the slot — editing a routine keeps the live session
 * in sync instead of stranding it with stale cues.
 *
 * `rest: true` re-resolves the rest from the slot's CURRENT rows for each log's
 * week, with the same precedence `startWorkout` uses — pushing the slot default
 * straight in would clobber a per-week override (Foundations prescribes one).
 * It runs no "untouched" test of its own: the session follows the slot, and
 * whether a settings edit may move the slot is decided once, by
 * `propagateSettingsToEnrolled`. Badges describe the planned exercise, so a
 * slot swapped to a variant keeps its own. Call after the slot/week rows are
 * written.
 */
export const propagateSlotMeta = (
  slotId: string,
  meta: { badges?: string[]; notes?: string | null; rest?: boolean },
  userId?: string,
): void => {
  const logs = db
    .select()
    .from(workoutLogs)
    .where(
      and(
        eq(workoutLogs.status, 'in_progress'),
        userId ? eq(workoutLogs.userId, userId) : undefined,
      ),
    )
    .all();
  const [slot] = meta.rest
    ? db.select().from(workoutDayExercises).where(eq(workoutDayExercises.id, slotId)).all()
    : [];
  const now = new Date();
  for (const log of logs) {
    if (!log.plannedSnapshot?.some((p) => p.slotId === slotId)) continue;
    const rest = slot ? resolveRest(slot, weekConfigFor(slotId, log.weekNumber)) : undefined;
    const next = log.plannedSnapshot.map((p) =>
      p.slotId === slotId
        ? {
            ...p,
            ...(meta.badges !== undefined && !p.originalExerciseId ? { badges: meta.badges } : {}),
            ...(meta.notes !== undefined ? { notes: meta.notes } : {}),
            // A swapped slot rests as the exercise on it, not as the planned one.
            ...(rest !== undefined && !p.originalExerciseId ? { restSeconds: rest } : {}),
          }
        : p,
    );
    // Only a real change stamps the log: `updatedAt` is what sync pushes.
    if (JSON.stringify(next) === JSON.stringify(log.plannedSnapshot)) continue;
    db.update(workoutLogs)
      .set({ plannedSnapshot: next, updatedAt: now })
      .where(eq(workoutLogs.id, log.id))
      .run();
  }
};

const weekConfigFor = (slotId: string, weekNumber: number): WeekConfig | null =>
  db
    .select()
    .from(weekConfigs)
    .where(
      and(eq(weekConfigs.workoutDayExerciseId, slotId), eq(weekConfigs.weekNumber, weekNumber)),
    )
    .all()[0] ?? null;

/**
 * What a slot asked last week, for the week objective (`week-objective.ts`):
 * the week before in its routine, or — in a routine's first week — the
 * previous routine of the copy, at its last week, on the slot that planned
 * the same exercise there. The slot's PLANNED exercise (`exercise_id`): a swap
 * for today does not change what the plan compares. Among the previous
 * routine's splits it prefers the same non-empty name, then a twin (exactly
 * the same exercises), then the first by order; within it the same
 * occurrence of the exercise (the second pulldown pairs with the second).
 * `otherPhase` names that routine when it is another phase (`phaseRoutineIds`:
 * Foundations' week-2 routine reads week 1 as last week). Null for an exercise
 * added today, or with nothing earlier. Expanded as `startWorkout` expands, so
 * the two weeks compare exactly as the sessions ran.
 */
export const previousWeekPlan = (input: {
  workoutDayId: string;
  weekNumber: number;
  slot: Pick<PlannedSlot, 'slotId' | 'added'>;
}): { groups: SetGroup[]; otherPhase: Pick<Routine, 'name' | 'orderIndex'> | null } | null => {
  const { workoutDayId, weekNumber, slot } = input;
  if (slot.added) return null;
  const [planned] = db
    .select()
    .from(workoutDayExercises)
    .where(eq(workoutDayExercises.id, slot.slotId))
    .all();
  // A slot added for today has no plan row at all.
  if (!planned || planned.workoutDayId !== workoutDayId) return null;
  if (weekNumber > 1) {
    return {
      groups: expandPrescription(weekConfigFor(planned.id, weekNumber - 1)),
      otherPhase: null,
    };
  }
  const [here] = db
    .select({ routine: routines, dayName: workoutDays.name })
    .from(workoutDays)
    .innerJoin(routines, eq(routines.id, workoutDays.routineId))
    .where(eq(workoutDays.id, workoutDayId))
    .all();
  if (!here) return null;
  const { routine } = here;
  const [previous] = db
    .select()
    .from(routines)
    .where(
      and(
        eq(routines.programId, routine.programId),
        sameCopy(routine.userProgramId),
        lt(routines.orderIndex, routine.orderIndex),
      ),
    )
    .orderBy(desc(routines.orderIndex))
    .limit(1)
    .all();
  if (!previous) return null;
  const planOf = (dayId: string) =>
    db
      .select()
      .from(workoutDayExercises)
      .where(eq(workoutDayExercises.workoutDayId, dayId))
      .orderBy(asc(workoutDayExercises.orderIndex))
      .all();
  const mine = planOf(workoutDayId);
  const exercisesOf = (slots: WorkoutDayExercise[]) => planKey(slots.map((s) => s.exerciseId));
  const occurrence = mine
    .filter((s) => s.exerciseId === planned.exerciseId)
    .findIndex((s) => s.id === planned.id);
  const candidates = db
    .select()
    .from(workoutDays)
    .where(eq(workoutDays.routineId, previous.id))
    .orderBy(asc(workoutDays.orderIndex))
    .all()
    .map((day) => ({ day, slots: planOf(day.id) }))
    .filter(({ slots }) => slots.some((s) => s.exerciseId === planned.exerciseId));
  const name = here.dayName.trim();
  const split =
    (name ? candidates.find(({ day }) => day.name.trim() === name) : undefined) ??
    candidates.find(({ slots }) => exercisesOf(slots) === exercisesOf(mine)) ??
    candidates[0];
  if (!split) return null;
  const matches = split.slots.filter((s) => s.exerciseId === planned.exerciseId);
  const match = matches[Math.max(0, occurrence)] ?? matches[matches.length - 1];
  return {
    groups: expandPrescription(weekConfigFor(match.id, previous.durationWeeks)),
    otherPhase: phaseRoutineIds(routine.id).includes(previous.id)
      ? null
      : { name: previous.name, orderIndex: previous.orderIndex },
  };
};

/** Persist a mid-session exercise reorder ("machine was taken, did legs first") —
 * the reordered snapshot IS the record of how the session actually ran. */
export const reorderSnapshot = (logId: string, orderedSlotIds: string[]): void => {
  const log = getWorkout(logId);
  if (!log?.plannedSnapshot) return;
  // The order must be an exact permutation — anything else is a caller bug,
  // and silently dropping a slot would lose planned work mid-session.
  if (orderedSlotIds.length !== log.plannedSnapshot.length) return;
  const bySlot = new Map(log.plannedSnapshot.map((p) => [p.slotId, p]));
  const next = orderedSlotIds.flatMap((slotId) => bySlot.get(slotId) ?? []);
  if (next.length !== log.plannedSnapshot.length) return;
  db.update(workoutLogs)
    .set({ plannedSnapshot: next, updatedAt: new Date() })
    .where(eq(workoutLogs.id, logId))
    .run();
};

type SummaryExercise = {
  exerciseId: string;
  /** Display name in the caller's locale. */
  name: string;
  topKg: number;
  /** Reps of the top set (the heaviest; ties keep the more reps). */
  topReps: number;
  /** It set a record (`record`): the share card's star. */
  isPr: boolean;
  /** The record, worded by `recordReason` — the same star the exercise page shows. */
  record: ExerciseRecord | null;
  /** Still within its first sessions (`BASELINE_SESSIONS`): no record can be set yet. */
  baseline: boolean;
  /** Body-weight kit: nothing estimates a max from it. */
  loadless: boolean;
};

export type SessionSummary = {
  volumeKg: number;
  setCount: number;
  durationSeconds: number;
  /** Display names of the exercises that set a record. */
  prs: string[];
  /** Every exercise with its top set, in logging order — the share card's rows. */
  exercises: SummaryExercise[];
  /** Planned sets skipped or left unfilled: missed volume, shown when above zero. */
  missedSets: number;
  /** The plan's sets, an exercise added today aside (`plannedSetCount`): the "18/20". */
  plannedSets: number;
  /** The exercise the session is remembered by (`pickTopExercise`); null with no set. */
  top: SessionTop | null;
};

/**
 * Post-workout summary: volume, working sets, duration, each exercise's
 * record (`records.ts`: something new on the bar, read against every earlier
 * completed session of the owner — so a past session shared later keeps its
 * records) and the top exercise (`pickTopExercise`, on the 8-week progress).
 */
export const sessionSummary = (logId: string, locale: Locale = 'en'): SessionSummary => {
  const log = getWorkout(logId);
  const rows = workingSetsOf(logId);
  // Unrounded: the share card and the day sheet round in the display unit.
  const volumeKg = rows.reduce((sum, r) => sum + setVolumeKg(r), 0);
  // A closed session keeps the length it was saved with (a past one is shared from the day sheet).
  const durationSeconds = log ? recordedDurationSeconds(log, Date.now()) : 0;

  const setsByExercise = new Map<string, SetLog[]>();
  for (const r of rows)
    setsByExercise.set(r.exerciseId, [...(setsByExercise.get(r.exerciseId) ?? []), r]);
  const facts = new Map(
    setsByExercise.size
      ? db
          .select({ id: exercises.id, name: exercises.name, equipment: exercises.equipment })
          .from(exercises)
          .where(inArray(exercises.id, [...setsByExercise.keys()]))
          .all()
          .map((e) => [e.id, e])
      : [],
  );
  const summaryExercises: SummaryExercise[] = [];
  const candidates: TopCandidate[] = [];
  for (const [exerciseId, sets] of setsByExercise) {
    const top = topSetOf(sets)!;
    const loadless = isLoadless(facts.get(exerciseId)?.equipment);
    // The lifter's own completed history before this session (sync can hold
    // another account's rows), rated as the exercise page rates it.
    const before = log ? ratedSessionsOf(log.userId, exerciseId, { before: log }) : [];
    const now: RatedSession = {
      logId,
      startedAt: log?.startedAt.getTime() ?? 0,
      finishedAt: (log?.completedAt ?? log?.startedAt)?.getTime() ?? 0,
      sets: rateSets(sets),
      prior: 0,
    };
    const record = log ? sessionRecord(before, now, { loadless }) : null;
    const entry: SummaryExercise = {
      exerciseId,
      name: exerciseDisplayName(
        { id: exerciseId, name: facts.get(exerciseId)?.name ?? exerciseId },
        locale,
      ),
      topKg: top.weightKg,
      topReps: top.reps,
      isPr: record != null,
      record,
      baseline: before.length < BASELINE_SESSIONS,
      loadless,
    };
    summaryExercises.push(entry);
    candidates.push({
      exerciseId,
      name: entry.name,
      topKg: entry.topKg,
      topReps: entry.topReps,
      record,
      volumeKg: sets.reduce((sum, s) => sum + setVolumeKg(s), 0),
      setCount: sets.length,
      progress: progressOf(before, now, { loadless })?.gain ?? null,
      strengthKg: bestStrength(now.sets, recordEstimate, loadless)?.s ?? null,
    });
  }
  const snapshot = log?.plannedSnapshot ?? [];
  // A skipped exercise misses what was left of it, not the sets it got: a
  // bench skipped after two of four logged sets missed two.
  const missedSets = snapshot.reduce(
    (sum, p) => sum + missedSetsOf(p, setsByExercise.get(p.exerciseId)?.length ?? 0),
    0,
  );
  return {
    volumeKg,
    setCount: rows.length,
    durationSeconds,
    prs: summaryExercises.filter((e) => e.isPr).map((e) => e.name),
    exercises: summaryExercises,
    missedSets,
    plannedSets: plannedSetCount(snapshot),
    top: pickTopExercise(candidates),
  };
};
