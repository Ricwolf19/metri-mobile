import { describe, expect, it } from 'vitest';

import { legacyRestFor } from './exercise-rest';
import { EXERCISE_SEEDS, type ExerciseSeed } from './exercises.seed';
import type { MuscleHead } from './muscles';

/**
 * The movement families of the catalog's muscle notes (`exercises.seed.ts`,
 * re-read 2026-12-03), each held to what it trains beyond its prime movers.
 */
const SQUATS = [
  'barbell-back-squat',
  'smith-machine-squat',
  'goblet-squat',
  'kettlebell-goblet-squat',
  'hack-squat',
  'leg-press',
  'single-leg-press',
];
const SINGLE_LEG = [
  'bulgarian-split-squat',
  'split-squat',
  'front-foot-elevated-split-squat',
  'walking-lunge',
  'reverse-lunge',
  'step-up',
];
const HINGES = [
  'deadlift',
  'sumo-deadlift',
  'romanian-deadlift',
  'dumbbell-romanian-deadlift',
  'single-leg-romanian-deadlift',
  'kettlebell-swing',
  'hip-thrust',
  'machine-hip-thrust',
  'smith-machine-hip-thrust',
  'single-leg-hip-thrust',
  'glute-bridge',
  'back-extension',
];
/** Standing, a free load the trunk braces: on the back, in the hands of a hinge, overhead. */
const BRACED = [
  'barbell-back-squat',
  'goblet-squat',
  'kettlebell-goblet-squat',
  'deadlift',
  'sumo-deadlift',
  'romanian-deadlift',
  'dumbbell-romanian-deadlift',
  'single-leg-romanian-deadlift',
  'kettlebell-swing',
  'overhead-press',
  'single-arm-dumbbell-shoulder-press',
];
const OVERHEAD_PRESSES = [
  'overhead-press',
  'seated-barbell-press',
  'seated-dumbbell-press',
  'machine-shoulder-press',
  'smith-machine-shoulder-press',
  'single-arm-dumbbell-shoulder-press',
];
const VERTICAL_PULLS = [
  'lat-pulldown',
  'supinated-lat-pulldown',
  'close-grip-lat-pulldown',
  'wide-grip-lat-pulldown',
  'pull-up',
  'assisted-pull-up',
  'chin-up',
  'negative-pull-up',
  'band-assisted-pull-up',
  'band-lat-pulldown',
  'single-arm-lat-pulldown',
];
const ROWS = [
  'machine-row',
  'dumbbell-row',
  'seated-cable-row',
  't-bar-row',
  'barbell-row',
  'chest-supported-row',
  'band-row',
  'single-arm-cable-row',
  'inverted-row',
];
/** A band's pull is too light to load the grip. */
const BANDS = ['band-lat-pulldown', 'band-row'];

const byId = new Map(EXERCISE_SEEDS.map((e) => [e.id, e]));
const seed = (id: string): ExerciseSeed => {
  const found = byId.get(id);
  if (!found) throw new Error(`no catalog exercise ${id}`);
  return found;
};

/** The ids in `ids` that do not train `head` as a secondary mover. */
const missingSecondary = (ids: readonly string[], head: MuscleHead): string[] =>
  ids.filter((id) => !seed(id).secondaryMuscles.includes(head));

/** The ids in `ids` that do not train `head` at all. */
const notTraining = (ids: readonly string[], head: MuscleHead): string[] =>
  ids.filter((id) => {
    const e = seed(id);
    return !e.primaryMuscles.includes(head) && !e.secondaryMuscles.includes(head);
  });

describe('catalog muscles by movement family', () => {
  it('trains the adductors in every squat, lunge and hinge, as a secondary mover', () => {
    expect(missingSecondary([...SQUATS, ...SINGLE_LEG, ...HINGES], 'adductors')).toEqual([]);
  });

  // A new squat, lunge or hinge must join a family above, or it skips the rule.
  it('leaves no squat, lunge or hinge out of the families', () => {
    const listed = new Set([...SQUATS, ...SINGLE_LEG, ...HINGES]);
    const unlisted = EXERCISE_SEEDS.filter(
      (e) =>
        /squat|lunge|step-up|deadlift|swing|thrust|leg-press|back-extension/.test(e.id) &&
        !listed.has(e.id),
    ).map((e) => e.id);
    // The sissy squat keeps the hip straight: the magnus has no hip to extend.
    expect(unlisted).toEqual(['sissy-squat']);
  });

  it('balances every single-leg stance on the calves', () => {
    expect(missingSecondary([...SINGLE_LEG, 'single-leg-romanian-deadlift'], 'calves')).toEqual([]);
  });

  it('braces every standing free load with the core', () => {
    const unbraced = BRACED.filter(
      (id) => notTraining([id], 'abs').length && notTraining([id], 'obliques').length,
    );
    expect(unbraced).toEqual([]);
    // A free bar on the back loads the erectors too.
    expect(notTraining(['barbell-back-squat'], 'lower_back')).toEqual([]);
  });

  it('gives the grip and the traps to the pulls from the floor', () => {
    const floor = ['deadlift', 'sumo-deadlift'];
    expect(missingSecondary(floor, 'forearms')).toEqual([]);
    expect(missingSecondary(floor, 'traps')).toEqual([]);
  });

  it('presses overhead with the triceps, the side delts and the traps', () => {
    for (const head of ['triceps', 'side_delts', 'traps'] as const) {
      expect(missingSecondary(OVERHEAD_PRESSES, head)).toEqual([]);
    }
  });

  it('pulls with the biceps, and with the grip wherever a bar or handle holds the load', () => {
    expect(missingSecondary([...VERTICAL_PULLS, ...ROWS], 'biceps')).toEqual([]);
    const gripped = [...VERTICAL_PULLS, ...ROWS].filter((id) => !BANDS.includes(id));
    expect(missingSecondary(gripped, 'forearms')).toEqual([]);
    expect(missingSecondary(ROWS, 'rear_delts')).toEqual([]);
    // A bent-over row holds the hinge on the erectors.
    expect(notTraining(['barbell-row', 't-bar-row'], 'lower_back')).toEqual([]);
  });

  it('trains the forearms in every curl', () => {
    const curls = EXERCISE_SEEDS.filter(
      (e) => /curl/.test(e.id) && e.primaryMuscles.includes('biceps'),
    ).map((e) => e.id);
    expect(curls.length).toBeGreaterThan(5);
    expect(notTraining(curls, 'forearms')).toEqual([]);
  });
});

/**
 * The rest the two-band rule older builds seeded slots with (`legacyRestFor`,
 * which counts secondary muscles) gave each catalog exercise of 2026-12-03.
 * Settings propagation reads that number as "untouched", so a muscle re-read
 * must never move it — that is why the isolation movements keep their one
 * muscle. An exercise added later has no such slots and is in neither list.
 */
const LEGACY_HEAVY = new Set([
  'band-face-pull',
  'band-pull-apart',
  'barbell-back-squat',
  'barbell-bench-press',
  'bulgarian-split-squat',
  'close-grip-bench-press',
  'close-grip-push-up',
  'deadlift',
  'decline-push-up',
  'deficit-push-up',
  'dumbbell-bench-press',
  'dumbbell-floor-press',
  'dumbbell-romanian-deadlift',
  'front-foot-elevated-split-squat',
  'goblet-squat',
  'hack-squat',
  'hip-thrust',
  'incline-bench-press',
  'incline-dumbbell-press',
  'kettlebell-goblet-squat',
  'kettlebell-swing',
  'leg-press',
  'machine-chest-press',
  'machine-shoulder-press',
  'overhead-press',
  'push-up',
  'reverse-lunge',
  'romanian-deadlift',
  'seated-barbell-press',
  'seated-dumbbell-press',
  'single-leg-romanian-deadlift',
  'sliding-leg-curl',
  'smith-machine-bench-press',
  'smith-machine-squat',
  'split-squat',
  'step-up',
  'sumo-deadlift',
  'walking-lunge',
]);
const LEGACY_DEFAULT = new Set([
  'assisted-pull-up',
  'back-extension',
  'band-assisted-pull-up',
  'band-lat-pulldown',
  'band-row',
  'barbell-curl',
  'barbell-row',
  'barbell-skullcrusher',
  'barbell-spider-curl',
  'cable-crunch',
  'cable-curl',
  'cable-fly',
  'cable-hammer-curl',
  'cable-kickback',
  'cable-lateral-raise',
  'cable-overhead-extension',
  'cable-pullover',
  'chest-supported-row',
  'chin-up',
  'close-grip-lat-pulldown',
  'crunch',
  'decline-sit-up',
  'dumbbell-curl',
  'dumbbell-fly',
  'dumbbell-kickback',
  'dumbbell-row',
  'french-press',
  'hammer-curl',
  'hanging-knee-raise',
  'incline-dumbbell-curl',
  'lat-pulldown',
  'lateral-raise',
  'leg-extension',
  'lying-leg-curl',
  'machine-crunch',
  'machine-fly',
  'machine-lateral-raise',
  'machine-preacher-curl',
  'machine-rear-delt-fly',
  'machine-row',
  'negative-pull-up',
  'nordic-hamstring-curl',
  'overhead-tricep-extension',
  'preacher-curl',
  'pull-up',
  'pullover',
  'rear-delt-fly',
  'seated-cable-row',
  'seated-calf-raise',
  'single-leg-calf-raise',
  'sissy-squat',
  'skullcrusher',
  'spider-curl',
  'standing-calf-raise',
  'standing-leg-curl',
  'supinated-lat-pulldown',
  't-bar-row',
  'tricep-pushdown',
  'wide-grip-lat-pulldown',
]);

describe('the legacy rest rule', () => {
  it('reads every catalog exercise as older builds seeded it', () => {
    const moved = EXERCISE_SEEDS.filter(
      (e) =>
        (LEGACY_HEAVY.has(e.id) && legacyRestFor(e) !== 180) ||
        (LEGACY_DEFAULT.has(e.id) && legacyRestFor(e) !== 120),
    ).map((e) => e.id);
    expect(moved).toEqual([]);
    expect(LEGACY_HEAVY.size + LEGACY_DEFAULT.size).toBe(97);
  });
});
