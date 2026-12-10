import { max } from 'drizzle-orm';
import { useMemo } from 'react';

import { db } from '@/db/client';
import { workoutDayExercises } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';

import { activeEnrollmentQuery } from '../enroll';
import { remainingProgramSlots } from './adapt.repo';

/**
 * What is left of the running program, live: re-read when the enrollment
 * moves (its cursor, a pause) and whenever a slot is written — a swap, an
 * undo, an edit — through the slots' newest stamp. Null with no program.
 */
export const useRemainingProgram = (userId: string) => {
  const { data: enrollments } = useLiveQuery(activeEnrollmentQuery(userId), [userId]);
  const enrollment = enrollments[0];
  const { data: stamps } = useLiveQuery(
    db.select({ at: max(workoutDayExercises.updatedAt) }).from(workoutDayExercises),
    [],
  );
  const stamp = Number(stamps[0]?.at ?? 0);
  return useMemo(
    () => (enrollment ? remainingProgramSlots(userId) : null),
    // The enrollment row and the stamp are the change signal the read itself cannot see.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, enrollment?.id, enrollment?.currentRoutineId, stamp],
  );
};
