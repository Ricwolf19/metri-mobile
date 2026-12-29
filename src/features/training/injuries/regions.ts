import type { Exercise, InjuryRegion, InjurySide } from '@/db/schema';
import type { TranslationKey } from '@/i18n/en';

import { exerciseHeads, type MuscleHead } from '../muscles';

/**
 * Which regions a problem can sit in, and which exercises load each one
 * (owner's call, 2026-12-10). The catalog knows muscles, not joints, so the
 * built-in exercises carry an AUTHORED decision each: `EXERCISE_REGIONS` lists
 * every catalog id, an empty list included, and `regions.test.ts` holds it to
 * `EXERCISE_SEEDS` (no id missing, none unknown) and to the rules below. A
 * custom exercise falls back on its primary muscles (`HEAD_REGION`).
 *
 * "Loads" means a lifter with pain there should expect the exercise to reach
 * it — never a diagnosis, and never a block: the lock is a warning the lifter
 * can override.
 *
 * - Lower back (`lumbar`): the spine carries or holds the load — a bar on the
 *   back, a standing press overhead, every hinge (deadlifts, RDLs, the swing,
 *   back extensions), the bent-over rows that hold the hinge, and loaded trunk
 *   flexion (cable / machine crunches, sit-ups, the hanging knee raise). A
 *   supported back (leg press, hack squat, a seated press, a chest-supported or
 *   one-arm row braced on the bench) and a goblet's light front load do not.
 * - Upper back & neck (`upper_back`): a bar on the upper back, heavy pulls from
 *   the floor that hang off the traps, overhead pressing, and the rows that
 *   drive the mid back.
 * - Shoulder: every press and fly, a delt as a prime mover (raises, rear-delt
 *   work, face pulls), the arm overhead (pulldowns, pull-ups, pullovers,
 *   overhead extensions, hanging), and the back squat's bar hold.
 * - Elbow: every curl and triceps extension, close-grip pressing, and the
 *   pulls that hang on the arms (pulldowns, pull-ups, rows).
 * - Wrist & hand: a free weight held in the hand for presses, pulls, curls and
 *   extensions, the hinges' grip, push-ups on the palms, and hanging. Machines,
 *   cables and light raises spare it.
 * - Hip: every squat, lunge and hinge, the hip thrust, and loaded hip flexion
 *   (sit-ups, knee raises).
 * - Knee: every squat, lunge, step-up and leg press, leg extensions and leg
 *   curls, Nordics, and the conventional / sumo pull off the floor.
 * - Ankle & foot: standing calf raises and the seated one, single-leg stances
 *   (lunges, split squats, step-ups, single-leg RDL) and free standing squats.
 *   A supported press (leg press, hack squat) does not.
 */

/** Regions with a left and a right: the spine has one of each. */
const SIDED: ReadonlySet<InjuryRegion> = new Set([
  'shoulder',
  'elbow',
  'wrist',
  'hip',
  'knee',
  'ankle',
]);

export const hasSides = (region: InjuryRegion): boolean => SIDED.has(region);

export const REGION_KEY: Record<InjuryRegion, TranslationKey> = {
  lumbar: 'injury.region.lumbar',
  upper_back: 'injury.region.upper_back',
  shoulder: 'injury.region.shoulder',
  elbow: 'injury.region.elbow',
  wrist: 'injury.region.wrist',
  hip: 'injury.region.hip',
  knee: 'injury.region.knee',
  ankle: 'injury.region.ankle',
};

export const SIDE_KEY: Record<InjurySide, TranslationKey> = {
  left: 'injury.side.left',
  right: 'injury.side.right',
  both: 'injury.side.both',
};

type R = readonly InjuryRegion[];

const BAR_ON_BACK: R = ['lumbar', 'upper_back', 'shoulder', 'hip', 'knee', 'ankle'];
const FLOOR_PULL: R = ['lumbar', 'upper_back', 'hip', 'knee', 'wrist'];
const HINGE_HELD: R = ['lumbar', 'hip', 'wrist'];
const FREE_PRESS: R = ['shoulder', 'wrist'];
const STANDING_PRESS: R = ['lumbar', 'upper_back', 'shoulder', 'elbow', 'wrist'];
const SEATED_FREE_PRESS: R = ['upper_back', 'shoulder', 'elbow', 'wrist'];
const MACHINE_PRESS: R = ['shoulder'];
const OVERHEAD_PULL: R = ['shoulder', 'elbow'];
const HANGING: R = ['shoulder', 'elbow', 'wrist'];
const ROW_SUPPORTED: R = ['upper_back', 'elbow'];
const ROW_FREE_HAND: R = ['upper_back', 'elbow', 'wrist'];
const ROW_BENT_OVER: R = ['lumbar', 'upper_back', 'elbow', 'wrist'];
const CURL_FREE: R = ['elbow', 'wrist'];
const ARM_HELD: R = ['elbow'];
const OVERHEAD_EXT_FREE: R = ['shoulder', 'elbow', 'wrist'];
const OVERHEAD_EXT_CABLE: R = ['shoulder', 'elbow'];
const LYING_EXT: R = ['elbow', 'wrist'];
const FLY: R = ['shoulder'];
const RAISE: R = ['shoulder'];
const SUPPORTED_SQUAT: R = ['hip', 'knee'];
const FREE_SQUAT: R = ['hip', 'knee', 'ankle'];
const SINGLE_LEG: R = ['hip', 'knee', 'ankle'];
const KNEE_ONLY: R = ['knee'];
const CALF: R = ['ankle'];
const PUSH_UP: R = ['shoulder', 'wrist'];
const LOADED_FLEXION: R = ['lumbar', 'hip'];

/**
 * Every built-in exercise's decision, by catalog id (`exercises.seed.ts`). An
 * empty list is a decision too: the plain crunch reaches no region here.
 */
export const EXERCISE_REGIONS: Readonly<Record<string, R>> = {
  // Squats: a bar on the back loads everything it rests on; a machine supports the trunk.
  'barbell-back-squat': BAR_ON_BACK,
  'smith-machine-squat': BAR_ON_BACK,
  'goblet-squat': FREE_SQUAT,
  'kettlebell-goblet-squat': FREE_SQUAT,
  'leg-press': SUPPORTED_SQUAT,
  'hack-squat': SUPPORTED_SQUAT,
  'sissy-squat': ['knee', 'ankle'],
  // Hinges.
  deadlift: FLOOR_PULL,
  'sumo-deadlift': FLOOR_PULL,
  'romanian-deadlift': HINGE_HELD,
  'dumbbell-romanian-deadlift': HINGE_HELD,
  'single-leg-romanian-deadlift': ['lumbar', 'hip', 'ankle'],
  'kettlebell-swing': HINGE_HELD,
  'back-extension': ['lumbar', 'hip'],
  'hip-thrust': ['hip'],
  // Single leg.
  'bulgarian-split-squat': SINGLE_LEG,
  'split-squat': SINGLE_LEG,
  'front-foot-elevated-split-squat': SINGLE_LEG,
  'walking-lunge': SINGLE_LEG,
  'reverse-lunge': SINGLE_LEG,
  'step-up': SINGLE_LEG,
  // Knee isolation and the hamstrings' knee flexion.
  'leg-extension': KNEE_ONLY,
  'lying-leg-curl': KNEE_ONLY,
  'standing-leg-curl': KNEE_ONLY,
  'nordic-hamstring-curl': KNEE_ONLY,
  'sliding-leg-curl': ['knee', 'hip'],
  // Calves.
  'standing-calf-raise': CALF,
  'seated-calf-raise': CALF,
  'single-leg-calf-raise': CALF,
  // Chest presses: a free weight is held in the hand, a machine's handle spares the wrist.
  'barbell-bench-press': FREE_PRESS,
  'incline-bench-press': FREE_PRESS,
  'dumbbell-bench-press': FREE_PRESS,
  'incline-dumbbell-press': FREE_PRESS,
  'dumbbell-floor-press': FREE_PRESS,
  'smith-machine-bench-press': MACHINE_PRESS,
  'machine-chest-press': MACHINE_PRESS,
  'close-grip-bench-press': ['shoulder', 'elbow', 'wrist'],
  'push-up': PUSH_UP,
  'deficit-push-up': PUSH_UP,
  'decline-push-up': PUSH_UP,
  'close-grip-push-up': ['shoulder', 'elbow', 'wrist'],
  // Flies.
  'dumbbell-fly': FLY,
  'cable-fly': FLY,
  'machine-fly': FLY,
  // Overhead presses.
  'overhead-press': STANDING_PRESS,
  'seated-barbell-press': SEATED_FREE_PRESS,
  'seated-dumbbell-press': SEATED_FREE_PRESS,
  'machine-shoulder-press': ['upper_back', 'shoulder', 'elbow'],
  // Delts as the prime mover.
  'lateral-raise': RAISE,
  'cable-lateral-raise': RAISE,
  'machine-lateral-raise': RAISE,
  'rear-delt-fly': RAISE,
  'machine-rear-delt-fly': RAISE,
  'band-face-pull': RAISE,
  'band-pull-apart': RAISE,
  // Pulls overhead.
  'lat-pulldown': OVERHEAD_PULL,
  'supinated-lat-pulldown': OVERHEAD_PULL,
  'close-grip-lat-pulldown': OVERHEAD_PULL,
  'wide-grip-lat-pulldown': OVERHEAD_PULL,
  'band-lat-pulldown': OVERHEAD_PULL,
  'pull-up': HANGING,
  'chin-up': HANGING,
  'negative-pull-up': HANGING,
  'band-assisted-pull-up': HANGING,
  'assisted-pull-up': OVERHEAD_PULL,
  // Pullovers keep the elbows still, the arm overhead.
  pullover: ['shoulder', 'wrist'],
  'cable-pullover': ['shoulder'],
  // Rows: bent over holds the hinge; braced on a bench or a pad, the back rests.
  'barbell-row': ROW_BENT_OVER,
  't-bar-row': ROW_BENT_OVER,
  'dumbbell-row': ROW_FREE_HAND,
  'chest-supported-row': ROW_FREE_HAND,
  'machine-row': ROW_SUPPORTED,
  'seated-cable-row': ROW_SUPPORTED,
  'band-row': ROW_SUPPORTED,
  // Curls: a free weight grips, a cable or a machine handle lighter.
  'barbell-curl': CURL_FREE,
  'dumbbell-curl': CURL_FREE,
  'hammer-curl': CURL_FREE,
  'incline-dumbbell-curl': CURL_FREE,
  'preacher-curl': CURL_FREE,
  'spider-curl': CURL_FREE,
  'barbell-spider-curl': CURL_FREE,
  'cable-curl': ARM_HELD,
  'cable-hammer-curl': ARM_HELD,
  'machine-preacher-curl': ARM_HELD,
  // Triceps.
  'tricep-pushdown': ARM_HELD,
  'cable-kickback': ARM_HELD,
  'dumbbell-kickback': CURL_FREE,
  'overhead-tricep-extension': OVERHEAD_EXT_FREE,
  'french-press': OVERHEAD_EXT_FREE,
  'cable-overhead-extension': OVERHEAD_EXT_CABLE,
  skullcrusher: LYING_EXT,
  'barbell-skullcrusher': LYING_EXT,
  // Trunk.
  crunch: [],
  'cable-crunch': LOADED_FLEXION,
  'machine-crunch': LOADED_FLEXION,
  'decline-sit-up': LOADED_FLEXION,
  'hanging-knee-raise': ['lumbar', 'hip', 'shoulder', 'wrist'],
  // Variants (seed v22), each read like its family's own kit.
  'smith-machine-shoulder-press': ['upper_back', 'shoulder', 'elbow'],
  // Standing, one dumbbell: the trunk resists the lean as the barbell's does.
  'single-arm-dumbbell-shoulder-press': STANDING_PRESS,
  'smith-machine-incline-press': MACHINE_PRESS,
  'machine-incline-press': MACHINE_PRESS,
  'incline-push-up': PUSH_UP,
  'cable-rear-delt-fly': RAISE,
  'cable-face-pull': RAISE,
  'single-arm-cable-row': ROW_SUPPORTED,
  // Hanging under a bar, the body straight: the grip holds it, the back rests.
  'inverted-row': ROW_FREE_HAND,
  'single-arm-lat-pulldown': OVERHEAD_PULL,
  'single-leg-press': SUPPORTED_SQUAT,
  'machine-hip-thrust': ['hip'],
  'smith-machine-hip-thrust': ['hip'],
  'single-leg-hip-thrust': ['hip'],
  'glute-bridge': ['hip'],
  'seated-leg-curl': KNEE_ONLY,
  'single-leg-extension': KNEE_ONLY,
  'calf-press': CALF,
  'concentration-curl': CURL_FREE,
  'dumbbell-preacher-curl': CURL_FREE,
  // The arm drawn back behind the body stretches the front of the shoulder.
  'bayesian-cable-curl': ['shoulder', 'elbow'],
  'band-curl': ARM_HELD,
  'single-arm-dumbbell-overhead-extension': OVERHEAD_EXT_FREE,
  'single-arm-cable-overhead-extension': OVERHEAD_EXT_CABLE,
  'rope-pushdown': ARM_HELD,
  'single-arm-cable-pushdown': ARM_HELD,
  'band-pushdown': ARM_HELD,
  // Glutes on their own (seed v23). The kickback's standing leg only holds the
  // body, with a hand on the tower: the hip that moves is what it loads.
  'hip-abduction-machine': ['hip'],
  'cable-glute-kickback': ['hip'],
};

/**
 * A custom exercise's regions from its PRIMARY muscles: what drives the
 * movement is what reaches the joint. Lats and the trunk muscles name no region
 * (a row and a pulldown load different joints; a plank none in particular).
 */
const HEAD_REGION: Partial<Record<MuscleHead, InjuryRegion>> = {
  lower_back: 'lumbar',
  mid_back: 'upper_back',
  traps: 'upper_back',
  chest: 'shoulder',
  upper_chest: 'shoulder',
  front_delts: 'shoulder',
  side_delts: 'shoulder',
  rear_delts: 'shoulder',
  biceps: 'elbow',
  triceps: 'elbow',
  forearms: 'wrist',
  glutes: 'hip',
  adductors: 'hip',
  hamstrings: 'hip',
  quads: 'knee',
  calves: 'ankle',
};

type Regioned = Pick<Exercise, 'id' | 'primaryMuscles' | 'category'>;

/** The regions an exercise loads: the catalog's decision, else its primary muscles'. */
export const exerciseRegions = (exercise: Regioned): InjuryRegion[] => {
  const authored = EXERCISE_REGIONS[exercise.id];
  if (authored) return [...authored];
  const out: InjuryRegion[] = [];
  for (const head of exerciseHeads(exercise)) {
    const region = HEAD_REGION[head];
    if (region && !out.includes(region)) out.push(region);
  }
  return out;
};
