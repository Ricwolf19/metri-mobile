import { describe, expect, it } from 'vitest';

import type { TFunction } from '@/i18n';
import { en } from '@/i18n/en';
import { interpolate } from '@/i18n/interpolate';

import { EXERCISE_SEEDS } from '../exercises.seed';

import {
  NO_LOCKS,
  lockFor,
  lockNames,
  makeLockIndex,
  problemName,
  spareLocked,
  sparingAlternatives,
  type ActiveProblem,
} from './locks';

const LUMBAR: ActiveProblem = { id: 'p1', region: 'lumbar', side: null, startedOn: '2026-12-01' };
const LEFT_KNEE: ActiveProblem = {
  id: 'p2',
  region: 'knee',
  side: 'left',
  startedOn: '2026-12-05',
};

const t: TFunction = (key, vars) => interpolate(en[key], vars, 'point-comma');

describe('lockFor', () => {
  it('names the active problems the exercise loads, or none', () => {
    expect(lockFor(['lumbar', 'hip'], [LUMBAR, LEFT_KNEE])).toEqual({ problems: [LUMBAR] });
    expect(lockFor(['hip', 'knee'], [LUMBAR, LEFT_KNEE])).toEqual({ problems: [LEFT_KNEE] });
    expect(lockFor(['lumbar', 'knee'], [LUMBAR, LEFT_KNEE])).toEqual({
      problems: [LUMBAR, LEFT_KNEE],
    });
    expect(lockFor(['shoulder'], [LUMBAR])).toBeNull();
    expect(lockFor([], [LUMBAR])).toBeNull();
  });
});

describe('makeLockIndex', () => {
  it('locks a catalog exercise by its authored regions', () => {
    const locks = makeLockIndex([LUMBAR], []);
    expect(locks.lockOf('deadlift')).toEqual({ problems: [LUMBAR] });
    expect(locks.lockOf('leg-press')).toBeNull();
    expect(locks.lockOf('barbell-bench-press')).toBeNull();
  });

  it('locks a custom exercise by its muscles, and an unknown id by nothing', () => {
    const locks = makeLockIndex(
      [LUMBAR],
      [{ id: 'my-hinge', primaryMuscles: ['lower_back'], category: 'back' }],
    );
    expect(locks.lockOf('my-hinge')).toEqual({ problems: [LUMBAR] });
    expect(locks.lockOf('gone')).toBeNull();
  });

  it('locks nothing with no active problem', () => {
    expect(makeLockIndex([], [])).toBe(NO_LOCKS);
    expect(NO_LOCKS.lockOf('deadlift')).toBeNull();
  });
});

describe('spareLocked', () => {
  // The owner's case: a lumbar problem, a back squat to replace.
  it('never suggests an alternative that loads an active region, in the order given', () => {
    const locks = makeLockIndex([LUMBAR], []);
    const ids = ['smith-machine-squat', 'leg-press', 'deadlift', 'hack-squat', 'goblet-squat'];
    expect(spareLocked(ids, (id) => id, locks)).toEqual([
      'leg-press',
      'hack-squat',
      'goblet-squat',
    ]);
  });

  it('spares every active problem at once', () => {
    const locks = makeLockIndex([LUMBAR, LEFT_KNEE], []);
    expect(
      spareLocked(
        [{ id: 'leg-press' }, { id: 'hip-thrust' }, { id: 'romanian-deadlift' }],
        (o) => o.id,
        locks,
      ),
    ).toEqual([{ id: 'hip-thrust' }]);
  });
});

describe('problemName', () => {
  it('says the side only where the region has two', () => {
    expect(problemName(LUMBAR, t)).toBe('Lower back');
    expect(problemName(LEFT_KNEE, t)).toBe('Knee (left side)');
    // A side stored on the spine (a hand-written file) is not spoken.
    expect(problemName({ region: 'lumbar', side: 'left' }, t)).toBe('Lower back');
    expect(lockNames({ problems: [LUMBAR, LEFT_KNEE] }, t)).toBe('Lower back, Knee (left side)');
  });
});

describe('sparingAlternatives', () => {
  const byId = (id: string) => EXERCISE_SEEDS.find((e) => e.id === id)!;
  const locks = makeLockIndex([LUMBAR], []);

  it('never offers an exercise that loads an active problem', () => {
    const { variants, others } = sparingAlternatives(
      byId('barbell-row'),
      ['t-bar-row', 'chest-supported-row'],
      EXERCISE_SEEDS,
      locks,
    );
    expect(variants.map((e) => e.id)).toContain('chest-supported-row');
    expect(variants.map((e) => e.id)).not.toContain('t-bar-row');
    expect(others.length).toBeGreaterThan(0);
    for (const e of [...variants, ...others]) expect(locks.lockOf(e.id), e.id).toBeNull();
  });

  it('leaves out the exercise itself and whatever is already taken', () => {
    const { variants, others } = sparingAlternatives(
      byId('barbell-row'),
      ['barbell-row', 'chest-supported-row', 'machine-row'],
      EXERCISE_SEEDS,
      locks,
      new Set(['machine-row']),
    );
    const ids = [...variants, ...others].map((e) => e.id);
    expect(ids).not.toContain('barbell-row');
    expect(ids).not.toContain('machine-row');
    // The plan's own alternatives lead; the movement on other kit follows.
    expect(variants[0].id).toBe('chest-supported-row');
  });

  it('offers everything the plan holds when nothing is active', () => {
    const { variants } = sparingAlternatives(
      byId('barbell-row'),
      ['t-bar-row'],
      EXERCISE_SEEDS,
      NO_LOCKS,
    );
    expect(variants.map((e) => e.id)).toContain('t-bar-row');
  });
});
