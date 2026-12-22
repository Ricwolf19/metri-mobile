import type { Exercise } from '@/db/schema';

import { EXERCISE_REGIONS, exerciseRegions } from './injuries/regions';
import { exerciseHeads, knownHeads, type MuscleHead } from './muscles';

/**
 * What a set to failure costs on an exercise (owner): the same flame means little on a lateral
 * raise and a lot on a deadlift, so the effort check reads failure by it.
 *
 * - `high`: a heavy lift the spine carries or holds — squats, deadlifts, bent-over rows, the
 *   standing press. Failure there takes days to recover from and form goes before the muscle does.
 * - `low`: one joint, one small muscle — raises, curls, extensions, leg curls, calves, abs. It
 *   recovers fast, and the last reps are where such a light load does its work.
 * - `moderate`: everything between (presses, machine rows, pulldowns, lunges).
 *
 * Read from what each exercise already carries: the spine from the injury regions
 * (`EXERCISE_REGIONS`), the joints from its secondary muscles (the catalogue gives an isolation
 * none, a curl its forearms). A custom exercise that names no secondary muscle says nothing about
 * its joints: with a big muscle it stays `moderate`, never waved through as `low`.
 */
export type FailureCost = 'low' | 'moderate' | 'high';

type Costed = Pick<
  Exercise,
  'id' | 'category' | 'equipment' | 'primaryMuscles' | 'secondaryMuscles'
>;

const SMALL: ReadonlySet<MuscleHead> = new Set([
  'front_delts',
  'side_delts',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'calves',
  'adductors',
]);

/** Muscles that move a barbell only in a squat or a hinge. */
const SQUAT_OR_HINGE: ReadonlySet<MuscleHead> = new Set(['quads', 'hamstrings', 'lower_back']);

export const failureCost = (exercise: Costed): FailureCost => {
  const primary = exerciseHeads(exercise);
  const helpers = knownHeads(exercise.secondaryMuscles).length;
  const { equipment } = exercise;
  const loaded = equipment !== 'bodyweight' && equipment !== 'band';
  const spine = helpers >= 2 && exerciseRegions(exercise).includes('lumbar');
  const barbellLeg = equipment === 'barbell' && primary.some((h) => SQUAT_OR_HINGE.has(h));
  if (loaded && (spine || barbellLeg)) return 'high';
  if (helpers <= 1 && primary.length && primary.every((h) => SMALL.has(h))) return 'low';
  // A catalogue exercise with no helper is an isolation, whatever its muscle's size.
  return helpers === 0 && exercise.id in EXERCISE_REGIONS ? 'low' : 'moderate';
};
