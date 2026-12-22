import { and, asc, eq, inArray, notInArray, or, isNull } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  exerciseNotes,
  exerciseSettings,
  exercises,
  userPrograms,
  weekConfigs,
  workoutDayExercises,
  type Equipment,
  type Exercise,
  type ExerciseCategory,
} from '@/db/schema';
import { recordDeletion } from '@/features/sync/tombstones';
import { randomId } from '@/lib/crypto';

/** A single exercise by id. */
export const getExercise = (id: string): Exercise | null => {
  const [row] = db.select().from(exercises).where(eq(exercises.id, id)).all();
  return row ?? null;
};

/**
 * Live query of the exercise library: global seeds (`userId` null) plus the
 * user's own custom exercises, optionally filtered to one category, A→Z.
 */
export const exercisesQuery = (userId: string, category?: ExerciseCategory) => {
  const owned = or(isNull(exercises.userId), eq(exercises.userId, userId));
  return db
    .select()
    .from(exercises)
    .where(category ? and(owned, eq(exercises.category, category)) : owned)
    .orderBy(asc(exercises.name));
};

/** What the session needs to know about an exercise beyond its snapshot: how
 * it is loaded and whether each side is logged on its own. Live, so a custom
 * exercise edited mid-program is reflected on the card. */
export const exerciseFactsQuery = (ids: string[]) =>
  db
    .select({ id: exercises.id, equipment: exercises.equipment, unilateral: exercises.unilateral })
    .from(exercises)
    .where(inArray(exercises.id, ids.length ? ids : ['']));

/* ── Custom exercises (user-authored library entries) ────────────────────────── */

export type ExerciseInput = {
  name: string;
  category: ExerciseCategory;
  equipment?: Equipment | null;
  unilateral?: boolean;
  primaryMuscles?: string[] | null;
  instructions?: string | null;
};

export const createCustomExercise = (userId: string, input: ExerciseInput): Exercise => {
  const [row] = db
    .insert(exercises)
    .values({
      id: randomId(),
      name: input.name,
      category: input.category,
      equipment: input.equipment ?? null,
      unilateral: input.unilateral ?? false,
      primaryMuscles: input.primaryMuscles ?? null,
      instructions: input.instructions ?? null,
      isCustom: true,
      userId,
    })
    .returning()
    .all();
  return row;
};

/**
 * The enrollments the lifter ended. Their copies stay so they can be picked up
 * again (`resume.repo.ts`), but they are no program in use: an exercise only
 * they plan may still be deleted, and their slots of it go with it. The
 * lifter's OWN only: sync can hold another account's rows, and its ended
 * copies are neither this lifter's to free an exercise by nor to delete from.
 */
const endedCopyIds = (userId: string): string[] =>
  db
    .select({ id: userPrograms.id })
    .from(userPrograms)
    .where(and(eq(userPrograms.userId, userId), eq(userPrograms.status, 'abandoned')))
    .all()
    .map((r) => r.id);

/** True when an exercise is referenced by a routine slot outside an ended copy (blocks deletion). */
const isExerciseInUse = (id: string, ended: readonly string[]): boolean => {
  const [row] = db
    .select({ id: workoutDayExercises.id })
    .from(workoutDayExercises)
    .where(
      and(
        eq(workoutDayExercises.exerciseId, id),
        ended.length
          ? or(
              isNull(workoutDayExercises.userProgramId),
              notInArray(workoutDayExercises.userProgramId, [...ended]),
            )
          : undefined,
      ),
    )
    .limit(1)
    .all();
  return !!row;
};

/** An ended copy's slots of a deleted exercise, with their weeks (tombstoned for sync). */
const dropEndedSlotsOf = (id: string, ended: readonly string[]): void => {
  if (!ended.length) return;
  const slotIds = db
    .select({ id: workoutDayExercises.id })
    .from(workoutDayExercises)
    .where(
      and(
        eq(workoutDayExercises.exerciseId, id),
        inArray(workoutDayExercises.userProgramId, [...ended]),
      ),
    )
    .all()
    .map((r) => r.id);
  if (!slotIds.length) return;
  const cfgIds = db
    .select({ id: weekConfigs.id })
    .from(weekConfigs)
    .where(inArray(weekConfigs.workoutDayExerciseId, slotIds))
    .all()
    .map((r) => r.id);
  db.delete(weekConfigs).where(inArray(weekConfigs.workoutDayExerciseId, slotIds)).run();
  recordDeletion('week_configs', cfgIds);
  db.delete(workoutDayExercises).where(inArray(workoutDayExercises.id, slotIds)).run();
  recordDeletion('workout_day_exercises', slotIds);
};

/**
 * Delete a user-owned exercise. Returns false (a no-op) when it isn't the user's
 * or it's still referenced by a routine, so the caller can warn. A program the
 * lifter ended keeps no hold on it: its slots of the exercise go too.
 */
export const deleteCustomExercise = (id: string, userId: string): boolean => {
  const ex = getExercise(id);
  if (!ex || ex.userId !== userId || !ex.isCustom) return false;
  const ended = endedCopyIds(userId);
  if (isExerciseInUse(id, ended)) return false;
  dropEndedSlotsOf(id, ended);
  db.delete(exercises)
    .where(and(eq(exercises.id, id), eq(exercises.userId, userId)))
    .run();
  recordDeletion('exercises', id);
  // Its per-user defaults go with it — an orphan row would sync forever.
  const setting = db
    .select({ id: exerciseSettings.id })
    .from(exerciseSettings)
    .where(and(eq(exerciseSettings.exerciseId, id), eq(exerciseSettings.userId, userId)))
    .all()[0];
  if (setting) {
    db.delete(exerciseSettings).where(eq(exerciseSettings.id, setting.id)).run();
    recordDeletion('exercise_settings', setting.id);
  }
  // So does the lifter's note. Local-only table: no tombstone to record.
  db.delete(exerciseNotes)
    .where(and(eq(exerciseNotes.exerciseId, id), eq(exerciseNotes.userId, userId)))
    .run();
  return true;
};
