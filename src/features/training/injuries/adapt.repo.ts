import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  exercises,
  injuries,
  routines,
  userPrograms,
  weekConfigs,
  workoutDayExercises,
  workoutDays,
  type Exercise,
  type InjuryAdaptation,
  type WorkoutDayExercise,
} from '@/db/schema';

import { activeEnrollmentQuery } from '../enroll';
import { dayPlans, swapSlotsTo } from '../session.repo';
import { getInjury } from './injuries.repo';
import type { ExerciseLock, LockIndex } from './locks';

/*
 * Adapting the running program around a problem (owner's call, 2026-12-10):
 * one flow lists the exercises the problem locks in what is left of the
 * program, and a swap changes one of them on every split at once — the swap's
 * "rest of the cycle" scope (`swapSlotsTo`), recorded on the problem
 * (`injuries.adaptations`) so it can be changed or undone later.
 */

/** One planned slot of the running program, with where it sits. */
export type ProgramSlot = {
  slot: WorkoutDayExercise;
  exercise: Exercise;
  day: { id: string; name: string; orderIndex: number };
  routine: { id: string; name: string; orderIndex: number };
};

/**
 * The running program's slots from its current phase on — what is left to
 * train, in phase, split and slot order. Null with no program running.
 */
export const remainingProgramSlots = (
  userId: string,
): { userProgramId: string; programId: string; rows: ProgramSlot[] } | null => {
  const [enrollment] = activeEnrollmentQuery(userId).all();
  if (!enrollment) return null;
  const copy = db
    .select({ id: routines.id, name: routines.name, orderIndex: routines.orderIndex })
    .from(routines)
    .where(
      and(eq(routines.programId, enrollment.programId), eq(routines.userProgramId, enrollment.id)),
    )
    .orderBy(asc(routines.orderIndex))
    .all();
  const current = copy.find((r) => r.id === enrollment.currentRoutineId);
  const left = copy.filter((r) => !current || r.orderIndex >= current.orderIndex);
  if (!left.length)
    return { userProgramId: enrollment.id, programId: enrollment.programId, rows: [] };
  const rows = db
    .select({
      slot: workoutDayExercises,
      exercise: exercises,
      day: { id: workoutDays.id, name: workoutDays.name, orderIndex: workoutDays.orderIndex },
      routineId: workoutDays.routineId,
    })
    .from(workoutDayExercises)
    .innerJoin(workoutDays, eq(workoutDays.id, workoutDayExercises.workoutDayId))
    .innerJoin(exercises, eq(exercises.id, workoutDayExercises.exerciseId))
    .where(
      inArray(
        workoutDays.routineId,
        left.map((r) => r.id),
      ),
    )
    .all();
  const routineOf = new Map(left.map((r) => [r.id, r]));
  return {
    userProgramId: enrollment.id,
    programId: enrollment.programId,
    rows: rows
      .map(({ slot, exercise, day, routineId }) => ({
        slot,
        exercise,
        day,
        routine: routineOf.get(routineId)!,
      }))
      .sort(
        (a, b) =>
          a.routine.orderIndex - b.routine.orderIndex ||
          a.day.orderIndex - b.day.orderIndex ||
          a.slot.orderIndex - b.slot.orderIndex,
      ),
  };
};

/** An exercise the problem locks in the program, with every slot that plans it. */
export type ExposedExercise = {
  exercise: Exercise;
  lock: ExerciseLock;
  slots: ProgramSlot[];
  /** The slots' own alternatives, in their order (a swap sheet's variants start here). */
  alternativeIds: string[];
};

/**
 * The program's exercises a problem locks (`problemId`; every active one when
 * absent), in the order the program first trains them.
 */
export const exposedExercises = (
  rows: readonly ProgramSlot[],
  locks: LockIndex,
  problemId?: string,
): ExposedExercise[] => {
  const byExercise = new Map<string, ExposedExercise>();
  for (const row of rows) {
    const lock = locks.lockOf(row.exercise.id);
    if (!lock || (problemId && !lock.problems.some((p) => p.id === problemId))) continue;
    const entry = byExercise.get(row.exercise.id) ?? {
      exercise: row.exercise,
      lock,
      slots: [],
      alternativeIds: [],
    };
    entry.slots.push(row);
    for (const id of row.slot.alternativeExerciseIds ?? []) {
      if (!entry.alternativeIds.includes(id)) entry.alternativeIds.push(id);
    }
    byExercise.set(row.exercise.id, entry);
  }
  return [...byExercise.values()];
};

const isRest = (v: unknown): boolean => v === null || typeof v === 'number';

/**
 * A problem's adaptations as stored, the well-formed ones only: the column is
 * JSON a file (an AI-written one included) may have shaped wrong, and an undo
 * must never throw on it.
 */
export const validAdaptations = (value: unknown): InjuryAdaptation[] =>
  Array.isArray(value)
    ? value.filter(
        (a): a is InjuryAdaptation =>
          typeof a === 'object' &&
          a !== null &&
          typeof a.fromExerciseId === 'string' &&
          typeof a.toExerciseId === 'string' &&
          typeof a.at === 'number' &&
          Array.isArray(a.slots) &&
          a.slots.every(
            (s: unknown) =>
              typeof s === 'object' &&
              s !== null &&
              typeof (s as { slotId?: unknown }).slotId === 'string' &&
              isRest((s as { restSeconds?: unknown }).restSeconds) &&
              Array.isArray((s as { weekRests?: unknown }).weekRests),
          ),
      )
    : [];

const adaptationsOf = (userId: string, injuryId: string): InjuryAdaptation[] =>
  validAdaptations(getInjury(userId, injuryId)?.adaptations);

const saveAdaptations = (userId: string, injuryId: string, list: InjuryAdaptation[]): void => {
  db.update(injuries)
    .set({ adaptations: list.length ? list : null, updatedAt: new Date() })
    .where(and(eq(injuries.id, injuryId), eq(injuries.userId, userId)))
    .run();
};

/** The rest a slot and its weeks hold now: what an undo puts back. */
const restsOf = (slot: WorkoutDayExercise): InjuryAdaptation['slots'][number] => ({
  slotId: slot.id,
  restSeconds: slot.defaultRestSeconds,
  weekRests: db
    .select({ id: weekConfigs.id, restSeconds: weekConfigs.restSeconds })
    .from(weekConfigs)
    .where(and(eq(weekConfigs.workoutDayExerciseId, slot.id), isNotNull(weekConfigs.restSeconds)))
    .all()
    .map((w) => ({ id: w.id, restSeconds: w.restSeconds! })),
});

/**
 * Swap `fromExerciseId` for `toExerciseId` on every split left in the running
 * program, at once. A split that already plans the new exercise keeps its slot
 * (sets are counted per exercise). Recorded on the problem; returns how many
 * slots changed (0: nothing to change, or no program, or not the owner's).
 */
export const adaptProgram = (
  userId: string,
  injuryId: string,
  fromExerciseId: string,
  toExerciseId: string,
): number => {
  if (fromExerciseId === toExerciseId || !getInjury(userId, injuryId)) return 0;
  const program = remainingProgramSlots(userId);
  if (!program) return 0;
  const targets = program.rows
    .filter((r) => r.slot.exerciseId === fromExerciseId && !dayPlans(r.day.id, toExerciseId))
    .map((r) => r.slot);
  if (!targets.length) return 0;
  const record: InjuryAdaptation = {
    fromExerciseId,
    toExerciseId,
    slots: targets.map(restsOf),
    at: Date.now(),
  };
  db.transaction(() => {
    swapSlotsTo(targets, toExerciseId, userId, program.userProgramId);
    saveAdaptations(userId, injuryId, [...adaptationsOf(userId, injuryId), record]);
  });
  return targets.length;
};

/**
 * The record's slots as they stand, still on the exercise it swapped in, and
 * only on one of the lifter's own enrolled copies: the ids come from stored
 * JSON a file may have written, so they never reach another lifter's program
 * (or a template).
 */
const stillSwapped = (userId: string, record: InjuryAdaptation): WorkoutDayExercise[] => {
  const ids = record.slots.map((s) => s.slotId);
  if (!ids.length) return [];
  return db
    .select({ slot: workoutDayExercises })
    .from(workoutDayExercises)
    .innerJoin(workoutDays, eq(workoutDays.id, workoutDayExercises.workoutDayId))
    .innerJoin(routines, eq(routines.id, workoutDays.routineId))
    .innerJoin(userPrograms, eq(userPrograms.id, routines.userProgramId))
    .where(
      and(
        inArray(workoutDayExercises.id, ids),
        eq(workoutDayExercises.exerciseId, record.toExerciseId),
        eq(userPrograms.userId, userId),
      ),
    )
    .all()
    .map((r) => r.slot);
};

/**
 * Another replacement for an adaptation (`at` names it): the slots still on
 * the one it swapped in move to `toExerciseId`. What they rested at before the
 * first swap is kept for an undo. Returns how many slots changed.
 */
export const changeAdaptation = (
  userId: string,
  injuryId: string,
  at: number,
  toExerciseId: string,
): number => {
  const list = adaptationsOf(userId, injuryId);
  const record = list.find((a) => a.at === at);
  if (!record || record.toExerciseId === toExerciseId) return 0;
  if (record.fromExerciseId === toExerciseId) return undoAdaptation(userId, injuryId, at);
  const program = remainingProgramSlots(userId);
  const targets = stillSwapped(userId, record).filter(
    (s) => !dayPlans(s.workoutDayId, toExerciseId),
  );
  // With no program running nothing is swapped, so the record keeps naming what its slots hold:
  // rewritten alone, its undo would look for the new exercise and never put the planned one back.
  if (targets.length && !program) return 0;
  db.transaction(() => {
    if (targets.length && program) {
      swapSlotsTo(targets, toExerciseId, userId, program.userProgramId);
    }
    saveAdaptations(
      userId,
      injuryId,
      list.map((a) => (a.at === at ? { ...a, toExerciseId } : a)),
    );
  });
  return targets.length;
};

/**
 * Put the planned exercise back where the adaptation swapped it out — only on
 * the slots still holding its replacement (a later swap by hand is the
 * lifter's word), with the rests they had — and drop the record. Returns how
 * many slots changed.
 */
export const undoAdaptation = (userId: string, injuryId: string, at: number): number => {
  const list = adaptationsOf(userId, injuryId);
  const record = list.find((a) => a.at === at);
  if (!record) return 0;
  const saved = new Map(record.slots.map((s) => [s.slotId, s]));
  const targets = stillSwapped(userId, record).filter(
    (s) => !dayPlans(s.workoutDayId, record.fromExerciseId),
  );
  const now = new Date();
  db.transaction((tx) => {
    for (const slot of targets) {
      const before = saved.get(slot.id);
      const alternatives = [...(slot.alternativeExerciseIds ?? []), record.toExerciseId].filter(
        (id, i, all) => id !== record.fromExerciseId && all.indexOf(id) === i,
      );
      tx.update(workoutDayExercises)
        .set({
          exerciseId: record.fromExerciseId,
          alternativeExerciseIds: alternatives,
          swap: null,
          defaultRestSeconds: before?.restSeconds ?? slot.defaultRestSeconds,
          updatedAt: now,
        })
        .where(eq(workoutDayExercises.id, slot.id))
        .run();
      // Only a week of this slot: the id is stored JSON too.
      for (const week of before?.weekRests ?? []) {
        tx.update(weekConfigs)
          .set({ restSeconds: week.restSeconds, updatedAt: now })
          .where(and(eq(weekConfigs.id, week.id), eq(weekConfigs.workoutDayExerciseId, slot.id)))
          .run();
      }
    }
    tx.update(injuries)
      .set({
        adaptations: list.length > 1 ? list.filter((a) => a.at !== at) : null,
        updatedAt: now,
      })
      .where(and(eq(injuries.id, injuryId), eq(injuries.userId, userId)))
      .run();
  });
  return targets.length;
};

/** The exercises planned on these splits, each once: what a program screen checks for locks. */
export const exerciseIdsOn = (dayIds: readonly string[]): string[] =>
  dayIds.length
    ? db
        .selectDistinct({ id: workoutDayExercises.exerciseId })
        .from(workoutDayExercises)
        .where(inArray(workoutDayExercises.workoutDayId, [...dayIds]))
        .all()
        .map((r) => r.id)
    : [];
