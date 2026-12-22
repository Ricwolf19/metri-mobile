import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  programs,
  routines,
  userPrograms,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
  workoutLogs,
  type EffortMode,
  type UserProgram,
} from '@/db/schema';
import type { Locale } from '@/i18n';
import { randomId } from '@/lib/crypto';

import { presetDayName, presetRoutineName } from './programs';

import {
  deriveTrainingWeekdays,
  isScheduleComplete,
  validateProgramForStart,
  type ProgramTree,
  type ScheduleEntry,
  type StartProblem,
} from './schedule';

/** Live query of the user's enrollment (active or paused), so the UI reacts to enroll/finish. */
export const activeEnrollmentQuery = (userId: string) =>
  db
    .select()
    .from(userPrograms)
    .where(and(eq(userPrograms.userId, userId), inArray(userPrograms.status, ['active', 'paused'])))
    .orderBy(desc(userPrograms.createdAt));

/** Live query of ONE of the user's enrollments, whatever its status (a session reads its mode). */
export const enrollmentQuery = (userId: string, userProgramId: string) =>
  db
    .select()
    .from(userPrograms)
    .where(and(eq(userPrograms.id, userProgramId), eq(userPrograms.userId, userId)));

/**
 * The lifter's effort logging for an enrollment (`effortModeFor` resolves what
 * a session runs in). Owner-scoped; stamps `updatedAt` so sync pushes it.
 */
export const setEffortMode = (userId: string, userProgramId: string, mode: EffortMode): void => {
  db.update(userPrograms)
    .set({ effortMode: mode, updatedAt: new Date() })
    .where(and(eq(userPrograms.id, userProgramId), eq(userPrograms.userId, userId)))
    .run();
};

/** Thrown when a template cannot start; `problems` is what the UI lists. */
export class StartValidationError extends Error {
  readonly problems: StartProblem[];
  constructor(problems: StartProblem[]) {
    super('Program is not ready to start.');
    this.name = 'StartValidationError';
    this.problems = problems;
  }
}

/**
 * Deep-copy TEMPLATE routines — their days, slots and week rows — into an
 * enrollment, every row tagged with `userProgramId` and re-pointed at its new
 * parent. Preset copy lands in `locale` (raw, the lifter's to edit from then
 * on); a day takes its weekday from `scheduleFor` (and a start time only where an
 * older build stored one — a plan holds days now). Returns template
 * id → copy id. Enrolling uses it for the whole tree; the seed for a phase a
 * preset restructured before the lifter reached it.
 */
export const copyTemplateRoutines = (input: {
  programId: string;
  routineIds: readonly string[];
  userProgramId: string;
  scheduleFor: (
    templateDayId: string,
  ) => { weekday: number | null; startMinute?: number | null } | undefined;
  locale: Locale;
  /**
   * The copy's id for a template row; random by default. The seed passes a
   * deterministic one, so two synced devices rebuilding the same phase write
   * the SAME rows instead of a copy each.
   */
  idFor?: (templateId: string) => string;
}): Map<string, string> => {
  const { programId, routineIds, userProgramId, scheduleFor, locale } = input;
  const newId = input.idFor ?? (() => randomId());
  const tplRoutines = routineIds.length
    ? db
        .select()
        .from(routines)
        .where(inArray(routines.id, [...routineIds]))
        .all()
    : [];
  const tplDays = tplRoutines.length
    ? db
        .select()
        .from(workoutDays)
        .where(
          inArray(
            workoutDays.routineId,
            tplRoutines.map((r) => r.id),
          ),
        )
        .all()
    : [];
  const tplSlots = tplDays.length
    ? db
        .select()
        .from(workoutDayExercises)
        .where(
          inArray(
            workoutDayExercises.workoutDayId,
            tplDays.map((d) => d.id),
          ),
        )
        .all()
    : [];
  const tplConfigs = tplSlots.length
    ? db
        .select()
        .from(weekConfigs)
        .where(
          inArray(
            weekConfigs.workoutDayExerciseId,
            tplSlots.map((s) => s.id),
          ),
        )
        .all()
    : [];
  // template id -> fresh copy id, so child rows can re-point at their new parent.
  const idMap = new Map<string, string>();
  const copyId = (templateId: string): string => {
    const id = newId(templateId);
    idMap.set(templateId, id);
    return id;
  };

  // Preset templates carry bilingual copy; the user's clone takes the strings
  // in the caller's locale at enroll time (raw, theirs to edit, from then on).
  for (const r of tplRoutines) {
    db.insert(routines)
      .values({
        id: copyId(r.id),
        programId: r.programId,
        name: presetRoutineName(programId, r.id, r.name, locale),
        orderIndex: r.orderIndex,
        durationWeeks: r.durationWeeks,
        rmTestWeek: r.rmTestWeek,
        userProgramId,
      })
      .run();
  }

  for (const d of tplDays) {
    const entry = scheduleFor(d.id);
    db.insert(workoutDays)
      .values({
        id: copyId(d.id),
        routineId: idMap.get(d.routineId)!,
        name: presetDayName(programId, d.routineId, d.id, d.name, locale),
        focusMuscles: d.focusMuscles,
        orderIndex: d.orderIndex,
        weekday: entry?.weekday ?? null,
        startMinute: entry?.startMinute ?? null,
        userProgramId,
      })
      .run();
  }

  for (const s of tplSlots) {
    db.insert(workoutDayExercises)
      .values({
        id: copyId(s.id),
        workoutDayId: idMap.get(s.workoutDayId)!,
        exerciseId: s.exerciseId,
        orderIndex: s.orderIndex,
        defaultRestSeconds: s.defaultRestSeconds,
        notes: s.notes,
        badges: s.badges,
        alternativeExerciseIds: s.alternativeExerciseIds,
        // A temporary swap belongs to the enrollment it was made in.
        swap: null,
        userProgramId,
      })
      .run();
  }

  for (const c of tplConfigs) {
    db.insert(weekConfigs)
      .values({
        id: newId(c.id),
        workoutDayExerciseId: idMap.get(c.workoutDayExerciseId)!,
        weekNumber: c.weekNumber,
        sets: c.sets,
        reps: c.reps,
        repsMax: c.repsMax,
        rirMin: c.rirMin,
        rirMax: c.rirMax,
        toFailure: c.toFailure,
        restSeconds: c.restSeconds,
        intensityType: c.intensityType,
        intensityValue: c.intensityValue,
        setGroups: c.setGroups,
        userProgramId,
      })
      .run();
  }

  return idMap;
};

/**
 * Enroll a user in a template program by **deep-copying** its structure into
 * user-owned rows tagged with the new `user_programs.id`. The template is never
 * mutated, so later customization stays isolated to this user's copy. The
 * `user_programs` row is written LAST — it's the commit point, so a failure
 * mid-copy leaves only orphan rows that are never queried.
 *
 * `schedule` is keyed by TEMPLATE day id and must cover every split; the
 * weekdays land on the copied days (templates stay schedule-free). No start
 * time: when in the day is the lifter's call, and the reminder's own setting.
 */
export const enrollInProgram = (
  userId: string,
  programId: string,
  schedule: ScheduleEntry[],
  /** Preset copy lands in the clone in this language (caller's UI locale). */
  locale: Locale = 'en',
): UserProgram => {
  const [program] = db.select().from(programs).where(eq(programs.id, programId)).all();
  if (!program) throw new Error('Program not found.');

  const userProgramId = randomId();

  // Load the template tree (all rows where userProgramId is null).
  const tplRoutines = db
    .select()
    .from(routines)
    .where(and(eq(routines.programId, programId), isNull(routines.userProgramId)))
    .orderBy(asc(routines.orderIndex))
    .all();

  const tplDays = db
    .select()
    .from(workoutDays)
    .where(
      inArray(
        workoutDays.routineId,
        tplRoutines.map((r) => r.id),
      ),
    )
    .all();
  const tplSlots = tplDays.length
    ? db
        .select()
        .from(workoutDayExercises)
        .where(
          inArray(
            workoutDayExercises.workoutDayId,
            tplDays.map((d) => d.id),
          ),
        )
        .all()
    : [];

  const tree: ProgramTree = {
    routines: tplRoutines.map((r) => ({
      ...r,
      days: tplDays
        .filter((d) => d.routineId === r.id)
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((d) => ({ ...d, slotCount: tplSlots.filter((s) => s.workoutDayId === d.id).length })),
    })),
  };
  const problems = validateProgramForStart(tree);
  if (problems.length) throw new StartValidationError(problems);
  if (!isScheduleComplete(tree, schedule)) throw new Error('Schedule is incomplete.');
  const scheduleByDay = new Map(schedule.map((e) => [e.dayId, e]));

  const idMap = copyTemplateRoutines({
    programId,
    routineIds: tplRoutines.map((r) => r.id),
    userProgramId,
    scheduleFor: (templateDayId) => scheduleByDay.get(templateDayId),
    locale,
  });

  const [enrollment] = db
    .insert(userPrograms)
    .values({
      id: userProgramId,
      userId,
      programId,
      status: 'active',
      startedAt: new Date(),
      currentRoutineId: idMap.get(tplRoutines[0].id)!,
      currentWeek: 1,
      trainingWeekdays: deriveTrainingWeekdays(
        tree.routines[0].days.map((d) => ({
          ...d,
          weekday: scheduleByDay.get(d.id)?.weekday ?? null,
          startMinute: null,
        })),
      ),
    })
    .returning()
    .all();

  return enrollment;
};

/**
 * Advance the enrolment after a finished session, when the current week is
 * complete (every day of the routine trained at this week number): next week →
 * next routine (by orderIndex, week 1) → program completed. Idempotent — safe
 * to call after every finish.
 */
export const advanceUserProgram = (userProgramId: string): void => {
  const [enrollment] = db
    .select()
    .from(userPrograms)
    .where(eq(userPrograms.id, userProgramId))
    .all();
  if (!enrollment || enrollment.status !== 'active') return;

  const owned = db
    .select()
    .from(routines)
    .where(eq(routines.userProgramId, userProgramId))
    .orderBy(asc(routines.orderIndex))
    .all();
  if (!owned.length) return;
  const current = owned.find((r) => r.id === enrollment.currentRoutineId) ?? owned[0];

  if (!isWeekComplete(userProgramId, current.id, enrollment.currentWeek)) return;

  if (enrollment.currentWeek < current.durationWeeks) {
    setEnrollmentPosition(userProgramId, current.id, enrollment.currentWeek + 1);
    return;
  }
  const next = owned.find((r) => r.orderIndex > current.orderIndex);
  if (next) {
    setEnrollmentPosition(userProgramId, next.id, 1);
    return;
  }
  db.update(userPrograms)
    .set({ status: 'completed', completedAt: new Date(), updatedAt: new Date() })
    .where(eq(userPrograms.id, userProgramId))
    .run();
};

/**
 * Every split of the routine is RESOLVED at this routine-relative week: a
 * completed session, or a `skipped` log (the lifter said the split is not
 * happening this week and the plan should move on). A week with an open or
 * abandoned session is not resolved.
 */
const isWeekComplete = (userProgramId: string, routineId: string, weekNumber: number): boolean => {
  const days = db
    .select({ id: workoutDays.id })
    .from(workoutDays)
    .where(eq(workoutDays.routineId, routineId))
    .all();
  if (!days.length) return false;
  const dayIds = new Set(days.map((d) => d.id));
  const done = new Set(
    db
      .select({ workoutDayId: workoutLogs.workoutDayId })
      .from(workoutLogs)
      .where(
        and(
          eq(workoutLogs.userProgramId, userProgramId),
          eq(workoutLogs.weekNumber, weekNumber),
          inArray(workoutLogs.status, ['completed', 'skipped']),
        ),
      )
      .all()
      .map((r) => r.workoutDayId)
      .filter((id) => dayIds.has(id)),
  );
  return done.size === dayIds.size;
};

/**
 * Move the enrollment back to a week a deleted session left unfinished — the
 * inverse of `advanceUserProgram`. It only ever rewinds, and never past that
 * week, so a position the lifter set by hand survives. A program that deletion
 * un-completes reopens only while the user has nothing else enrolled. Returns
 * whether the position moved.
 */
export const rewindUserProgram = (
  userProgramId: string,
  routineId: string,
  weekNumber: number,
): boolean => {
  const [enrollment] = db
    .select()
    .from(userPrograms)
    .where(eq(userPrograms.id, userProgramId))
    .all();
  if (!enrollment || enrollment.status === 'abandoned') return false;

  const owned = db
    .select()
    .from(routines)
    .where(eq(routines.userProgramId, userProgramId))
    .orderBy(asc(routines.orderIndex))
    .all();
  const target = owned.find((r) => r.id === routineId);
  if (!target) return false;

  if (enrollment.status === 'completed') {
    const [other] = db
      .select({ id: userPrograms.id })
      .from(userPrograms)
      .where(
        and(
          eq(userPrograms.userId, enrollment.userId),
          inArray(userPrograms.status, ['active', 'paused']),
        ),
      )
      .limit(1)
      .all();
    if (other) return false;
  } else {
    const current = owned.find((r) => r.id === enrollment.currentRoutineId) ?? owned[0];
    const before =
      target.orderIndex < current.orderIndex ||
      (target.id === current.id && weekNumber < enrollment.currentWeek);
    if (!before) return false;
  }
  if (isWeekComplete(userProgramId, target.id, weekNumber)) return false;

  if (enrollment.status === 'completed') {
    db.update(userPrograms)
      .set({ status: 'active', completedAt: null, updatedAt: new Date() })
      .where(eq(userPrograms.id, userProgramId))
      .run();
  }
  setEnrollmentPosition(userProgramId, target.id, weekNumber);
  return true;
};

/** Update the user's position within their program (routine + relative week). */
export const setEnrollmentPosition = (
  userProgramId: string,
  currentRoutineId: string,
  currentWeek: number,
): void => {
  db.update(userPrograms)
    .set({ currentRoutineId, currentWeek, updatedAt: new Date() })
    .where(eq(userPrograms.id, userProgramId))
    .run();
  refreshTrainingWeekdays(userProgramId);
};

/** Re-derive `training_weekdays` from the current phase's splits; call on phase change or live-copy reschedule. */
export const refreshTrainingWeekdays = (userProgramId: string): void => {
  const [enrollment] = db
    .select({ currentRoutineId: userPrograms.currentRoutineId })
    .from(userPrograms)
    .where(eq(userPrograms.id, userProgramId))
    .all();
  if (!enrollment?.currentRoutineId) return;
  const days = db
    .select()
    .from(workoutDays)
    .where(eq(workoutDays.routineId, enrollment.currentRoutineId))
    .all();
  const weekdays = deriveTrainingWeekdays(days);
  db.update(userPrograms)
    .set({ trainingWeekdays: weekdays.length ? weekdays : null, updatedAt: new Date() })
    .where(eq(userPrograms.id, userProgramId))
    .run();
};

/**
 * End (abandon) an enrollment. Its sessions stay, and so does its copy of the
 * program, where it stood (owner's request, 2026-12-21): Continue picks it up
 * at the same phase and week (`resumeEnrollment`). Before 1.32 this deleted the
 * copy, so an enrollment ended by an older build cannot be continued.
 */
export const abandonEnrollment = (userProgramId: string): void => {
  db.update(userPrograms)
    .set({ status: 'abandoned', updatedAt: new Date() })
    .where(eq(userPrograms.id, userProgramId))
    .run();
};
