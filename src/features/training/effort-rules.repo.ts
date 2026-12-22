import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  exercises,
  userPrograms,
  weekConfigs,
  workoutDayExercises,
  workoutLogs,
} from '@/db/schema';

import type { FailureRules } from './effort-anomalies';
import { failureCost, type FailureCost } from './failure-cost';
import { isBeginnerPreset } from './programs';

/** The exercises an enrollment sends to failure in every set of some week, a swap included: a top
 * set alone to failure asks nothing of the sets after it. */
const plannedToFailure = (userProgramId: string): ReadonlySet<string> =>
  new Set(
    db
      .select({
        exerciseId: workoutDayExercises.exerciseId,
        swap: workoutDayExercises.swap,
        toFailure: weekConfigs.toFailure,
        setGroups: weekConfigs.setGroups,
      })
      .from(workoutDayExercises)
      .innerJoin(weekConfigs, eq(weekConfigs.workoutDayExerciseId, workoutDayExercises.id))
      .where(eq(workoutDayExercises.userProgramId, userProgramId))
      .all()
      .filter((r) => (r.setGroups?.length ? r.setGroups.every((g) => g.toFailure) : r.toFailure))
      .flatMap((r) => (r.swap ? [r.exerciseId, r.swap.exerciseId] : [r.exerciseId])),
  );

/**
 * How the effort check reads a set to failure for this lifter: asked for by the plan its session was
 * trained under (a beginner preset asks it of everything, any other of the exercises it prescribes
 * so; a free session of nothing), and what it costs on each exercise. Read once per call: call it
 * again when the sessions may have changed.
 */
export const effortRules = (userId: string): Required<FailureRules> => {
  const costs = new Map<string, FailureCost>(
    db
      .select({
        id: exercises.id,
        category: exercises.category,
        equipment: exercises.equipment,
        primaryMuscles: exercises.primaryMuscles,
        secondaryMuscles: exercises.secondaryMuscles,
      })
      .from(exercises)
      .all()
      .map((e) => [e.id, failureCost(e)]),
  );
  const planOf = new Map(
    db
      .select({ logId: workoutLogs.id, id: userPrograms.id, programId: userPrograms.programId })
      .from(workoutLogs)
      .innerJoin(userPrograms, eq(userPrograms.id, workoutLogs.userProgramId))
      .where(eq(workoutLogs.userId, userId))
      .all()
      .map((r) => [r.logId, r]),
  );
  const planned = new Map<string, ReadonlySet<string>>();
  return {
    failureByDesign: (exerciseId, logId) => {
      const plan = planOf.get(logId);
      if (!plan) return false;
      if (isBeginnerPreset(plan.programId)) return true;
      let asked = planned.get(plan.id);
      if (!asked) {
        asked = plannedToFailure(plan.id);
        planned.set(plan.id, asked);
      }
      return asked.has(exerciseId);
    },
    failureCost: (exerciseId) => costs.get(exerciseId) ?? 'moderate',
  };
};
