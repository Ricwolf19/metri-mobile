import { describe, expect, it } from 'vitest';

import { EXERCISE_SEEDS } from './exercises.seed';
import { failureCost } from './failure-cost';

const cost = (id: string) => {
  const seed = EXERCISE_SEEDS.find((e) => e.id === id);
  if (!seed) throw new Error(`no ${id}`);
  return failureCost(seed);
};

const custom = (over: Partial<Parameters<typeof failureCost>[0]>) =>
  failureCost({
    id: 'mine',
    category: 'legs',
    equipment: 'machine',
    primaryMuscles: [],
    secondaryMuscles: [],
    ...over,
  });

describe('failureCost', () => {
  it.each([
    'barbell-back-squat',
    'smith-machine-squat',
    'deadlift',
    'sumo-deadlift',
    'romanian-deadlift',
    'barbell-row',
    'overhead-press',
  ])('%s costs the most', (id) => expect(cost(id)).toBe('high'));

  it.each([
    'lateral-raise',
    'cable-lateral-raise',
    'hammer-curl',
    'barbell-curl',
    'tricep-pushdown',
    'leg-extension',
    'lying-leg-curl',
    'standing-calf-raise',
    'machine-fly',
    'cable-crunch',
  ])('%s costs little', (id) => expect(cost(id)).toBe('low'));

  it.each([
    'barbell-bench-press',
    'leg-press',
    'lat-pulldown',
    'walking-lunge',
    'hip-thrust',
    'push-up',
    'back-extension',
  ])('%s sits between', (id) => expect(cost(id)).toBe('moderate'));

  it('reads a custom exercise by its muscles, never waving a big one through', () => {
    expect(custom({ equipment: 'barbell', primaryMuscles: ['quads'] })).toBe('high');
    expect(custom({ primaryMuscles: ['chest'] })).toBe('moderate');
    expect(custom({ primaryMuscles: ['side_delts'] })).toBe('low');
    // No muscle named at all: its category's.
    expect(custom({})).toBe('moderate');
  });
});
