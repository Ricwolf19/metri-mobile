import { describe, expect, it } from 'vitest';

import { INJURY_REGIONS, type InjuryRegion } from '@/db/schema';

import { EXERCISE_SEEDS, type ExerciseSeed } from '../exercises.seed';
import { EXERCISE_REGIONS, exerciseRegions, hasSides } from './regions';

const SEED_IDS = EXERCISE_SEEDS.map((e) => e.id);
const has = (seed: ExerciseSeed, head: string) =>
  seed.primaryMuscles.includes(head as never) || seed.secondaryMuscles.includes(head as never);
const regionsOf = (id: string): readonly InjuryRegion[] => EXERCISE_REGIONS[id] ?? [];
/** Every catalog exercise one rule says must load `region`, and where the map disagrees. */
const missing = (region: InjuryRegion, rule: (seed: ExerciseSeed) => boolean) =>
  EXERCISE_SEEDS.filter(rule)
    .filter((seed) => !regionsOf(seed.id).includes(region))
    .map((seed) => seed.id);

describe('the region map', () => {
  // A new catalog exercise must come with a decision, even an empty one.
  it('decides every built-in exercise, and names no exercise the catalog lacks', () => {
    expect(Object.keys(EXERCISE_REGIONS).sort()).toEqual([...SEED_IDS].sort());
  });

  it('names only known regions, each once', () => {
    for (const [id, regions] of Object.entries(EXERCISE_REGIONS)) {
      expect({ id, unknown: regions.filter((r) => !INJURY_REGIONS.includes(r)) }).toEqual({
        id,
        unknown: [],
      });
      expect({ id, regions: [...new Set(regions)] }).toEqual({ id, regions: [...regions] });
    }
  });

  // The owner's case: a lumbar problem locks the deadlifts, good-morning-type hinges, bent
  // rows, back squats and back extensions — every lift the lower back drives or holds.
  it('locks every lift the lower back drives or holds for a lumbar problem', () => {
    expect(missing('lumbar', (s) => has(s, 'lower_back'))).toEqual([]);
    for (const id of [
      'deadlift',
      'sumo-deadlift',
      'romanian-deadlift',
      'barbell-row',
      't-bar-row',
      'barbell-back-squat',
      'back-extension',
      'overhead-press',
    ]) {
      expect({ id, lumbar: regionsOf(id).includes('lumbar') }).toEqual({ id, lumbar: true });
    }
    // The back-friendly ways to keep training the legs and the back stay open.
    for (const id of [
      'leg-press',
      'hack-squat',
      'chest-supported-row',
      'machine-row',
      'goblet-squat',
    ]) {
      expect({ id, lumbar: regionsOf(id).includes('lumbar') }).toEqual({ id, lumbar: false });
    }
  });

  it('holds each region to the muscles that drive it', () => {
    const primary = (head: string) => (s: ExerciseSeed) => s.primaryMuscles.includes(head as never);
    expect(missing('knee', primary('quads'))).toEqual([]);
    expect(missing('ankle', primary('calves'))).toEqual([]);
    expect(missing('elbow', primary('biceps'))).toEqual([]);
    expect(missing('elbow', primary('triceps'))).toEqual([]);
    expect(missing('upper_back', primary('mid_back'))).toEqual([]);
    expect(missing('hip', primary('glutes'))).toEqual([]);
    for (const head of ['front_delts', 'side_delts', 'rear_delts', 'chest', 'upper_chest']) {
      expect({ head, missing: missing('shoulder', primary(head)) }).toEqual({ head, missing: [] });
    }
    // The hamstrings cross two joints: a curl bends the knee, a hinge the hip.
    expect(
      EXERCISE_SEEDS.filter(primary('hamstrings'))
        .filter((s) => !regionsOf(s.id).some((r) => r === 'hip' || r === 'knee'))
        .map((s) => s.id),
    ).toEqual([]);
  });
});

describe('exerciseRegions', () => {
  it("reads a catalog exercise's authored decision", () => {
    expect(
      exerciseRegions({ id: 'deadlift', primaryMuscles: ['hamstrings'], category: 'back' }),
    ).toEqual(['lumbar', 'upper_back', 'hip', 'knee', 'wrist']);
    expect(exerciseRegions({ id: 'crunch', primaryMuscles: ['abs'], category: 'core' })).toEqual(
      [],
    );
  });

  it("falls back on a custom exercise's primary muscles", () => {
    expect(
      exerciseRegions({
        id: 'my-good-morning',
        primaryMuscles: ['lower_back', 'hamstrings', 'glutes'],
        category: 'back',
      }),
    ).toEqual(['lumbar', 'hip']);
    expect(
      exerciseRegions({ id: 'my-plank', primaryMuscles: ['abs', 'obliques'], category: 'core' }),
    ).toEqual([]);
    // A legacy custom with no muscles reads its category's.
    expect(exerciseRegions({ id: 'old', primaryMuscles: null, category: 'legs' })).toEqual([
      'knee',
      'hip',
    ]);
  });
});

describe('hasSides', () => {
  it('gives the spine no side and every limb joint two', () => {
    expect(INJURY_REGIONS.filter(hasSides)).toEqual([
      'shoulder',
      'elbow',
      'wrist',
      'hip',
      'knee',
      'ankle',
    ]);
  });
});
