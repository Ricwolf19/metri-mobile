import type { Equipment, Exercise } from '@/db/schema';

import { exerciseHeads, type MuscleHead } from './muscles';

/** The exercise list's kit strip, after "All": every `Equipment` but `other`, which names no
 * kit a lifter could check against what they have. */
export const KIT_FILTERS: readonly Equipment[] = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
];

/** Whether an exercise passes the list's muscle and kit filters (`undefined` = any). An
 * exercise naming no kit passes only "All". */
export const matchesFilters = (
  e: Pick<Exercise, 'primaryMuscles' | 'category' | 'equipment'>,
  head: MuscleHead | undefined,
  kit: Equipment | undefined,
): boolean => (!head || exerciseHeads(e).includes(head)) && (!kit || e.equipment === kit);
