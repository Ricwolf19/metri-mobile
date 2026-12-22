import type { Equipment, ExerciseCategory } from '@/db/schema';
import type { CalcId } from '@/features/calculators/types';

import { EXERCISE_SEEDS, type ExerciseSeed } from './exercises.seed';

/** What the ranking reads of an exercise: a catalogue one or the lifter's own. */
type Subject = {
  id: string;
  category: ExerciseCategory;
  primaryMuscles: readonly string[] | null;
  secondaryMuscles: readonly string[] | null;
  equipment: Equipment | null;
};

/**
 * Up to `n` other catalogue exercises that train what this one trains most, closest first:
 * a shared main muscle counts three, a main muscle this one also works one, the same
 * category one, then the catalogue's order. One with no main muscle in common is never
 * listed. metrifitness.com's `relatedExercises` (`lib/training/library.ts`), over the app's
 * own catalogue (`EXERCISE_SEEDS`, which holds variants the web does not).
 */
export const relatedExercises = (
  exercise: Subject,
  n = 4,
  catalogue: readonly ExerciseSeed[] = EXERCISE_SEEDS,
): ExerciseSeed[] => {
  const primary = new Set<string>(exercise.primaryMuscles ?? []);
  const secondary = new Set<string>(exercise.secondaryMuscles ?? []);
  return catalogue
    .filter((other) => other.id !== exercise.id)
    .map((other, order) => {
      const shared = other.primaryMuscles.filter((m) => primary.has(m)).length;
      const helped = other.primaryMuscles.filter((m) => secondary.has(m)).length;
      const sameCategory = other.category === exercise.category ? 1 : 0;
      return { other, order, shared, score: 3 * shared + helped + sameCategory };
    })
    .filter((c) => c.shared > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, n)
    .map((c) => c.other);
};

/** Kit a home gym has: an exercise done with it links the home guide. */
const HOME_KIT = new Set<Equipment>(['bodyweight', 'band', 'kettlebell']);

/**
 * The guides and calculators an exercise page sends its reader on to (metrifitness.com's
 * `exerciseLinks`): technique and overload always, the home guide for home kit, the 1RM
 * calculator wherever a load is lifted and the plates for a barbell.
 */
export const exerciseLinks = (exercise: {
  equipment: Equipment | null;
}): { docs: string[]; calcs: CalcId[] } => {
  const kit = exercise.equipment;
  const loadless = kit === 'bodyweight' || kit === 'band';
  return {
    docs: [
      'lifting-technique',
      'progressive-overload',
      ...(kit && HOME_KIT.has(kit) ? ['training-at-home'] : []),
    ],
    calcs: [
      ...(loadless ? [] : (['onerm'] as const)),
      ...(kit === 'barbell' ? (['plates'] as const) : []),
    ],
  };
};
