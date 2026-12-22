import { describe, expect, it } from 'vitest';

import { en } from '@/features/docs/content/en';
import { es } from '@/features/docs/content/es';
import { CALC_IDS } from '@/features/calculators/types';

import type { Equipment } from '@/db/schema';

import { EXERCISE_SEEDS, type ExerciseSeed } from './exercises.seed';
import { exerciseLinks, relatedExercises } from './related-exercises';

const seed = (over: Partial<ExerciseSeed> & { id: string }): ExerciseSeed => ({
  name: over.id,
  category: 'chest',
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: 'barbell',
  ...over,
});

describe('relatedExercises', () => {
  const catalogue = [
    seed({ id: 'other-cat-shared', category: 'arms', primaryMuscles: ['chest'] }),
    seed({ id: 'helper-only', primaryMuscles: ['triceps'] }),
    seed({ id: 'same-cat-shared', primaryMuscles: ['chest'] }),
    seed({ id: 'two-shared', category: 'shoulders', primaryMuscles: ['chest', 'front_delts'] }),
    seed({ id: 'shared-and-helped', primaryMuscles: ['chest', 'triceps'] }),
    seed({ id: 'subject', primaryMuscles: ['chest', 'front_delts'] }),
  ];
  const subject = {
    id: 'subject',
    category: 'chest' as const,
    primaryMuscles: ['chest', 'front_delts'],
    secondaryMuscles: ['triceps'],
    equipment: 'barbell' as const,
  };

  // A shared main muscle 3, a main muscle it helps 1, the same category 1, then the catalogue's order.
  it('ranks by shared main muscles, then helped ones and the category', () => {
    expect(relatedExercises(subject, 4, catalogue).map((e) => e.id)).toEqual([
      'two-shared', // 6
      'shared-and-helped', // 3 + 1 + 1
      'same-cat-shared', // 3 + 1
      'other-cat-shared', // 3
    ]);
  });

  it('never lists itself, nor one with no main muscle in common', () => {
    const ids = relatedExercises(subject, 10, catalogue).map((e) => e.id);
    expect(ids).not.toContain('subject');
    expect(ids).not.toContain('helper-only');
  });

  it('lists nothing for an exercise naming no muscles', () => {
    expect(
      relatedExercises({ ...subject, primaryMuscles: null, secondaryMuscles: null }, 4, catalogue),
    ).toEqual([]);
  });

  // The app's own catalogue, its variants included: the back squat finds squats.
  it("reads the app's catalogue by default", () => {
    const squat = EXERCISE_SEEDS.find((e) => e.id === 'barbell-back-squat');
    if (!squat) throw new Error('no back squat');
    const related = relatedExercises(squat);
    expect(related).toHaveLength(4);
    for (const e of related) expect(e.primaryMuscles).toEqual(expect.arrayContaining(['quads']));
  });
});

describe('exerciseLinks', () => {
  it('sends a barbell lift to technique, overload, the 1RM and the plates', () => {
    expect(exerciseLinks({ equipment: 'barbell' })).toEqual({
      docs: ['lifting-technique', 'progressive-overload'],
      calcs: ['onerm', 'plates'],
    });
  });

  it('adds the home guide for home kit and drops the 1RM where nothing is lifted', () => {
    expect(exerciseLinks({ equipment: 'bodyweight' })).toEqual({
      docs: ['lifting-technique', 'progressive-overload', 'training-at-home'],
      calcs: [],
    });
    expect(exerciseLinks({ equipment: 'kettlebell' }).calcs).toEqual(['onerm']);
    expect(exerciseLinks({ equipment: null }).calcs).toEqual(['onerm']);
  });

  // "Read next" never opens an empty page: every guide it can name is there in both languages.
  it('names only guides and calculators that exist, in both languages', () => {
    const kits: (Equipment | null)[] = [
      'barbell',
      'dumbbell',
      'machine',
      'cable',
      'bodyweight',
      'kettlebell',
      'band',
      'other',
      null,
    ];
    const [enIds, esIds] = [new Set(en.map((d) => d.id)), new Set(es.map((d) => d.id))];
    for (const equipment of kits) {
      const { docs, calcs } = exerciseLinks({ equipment });
      for (const id of docs) {
        expect(enIds.has(id), id).toBe(true);
        expect(esIds.has(id), `${id} (es)`).toBe(true);
      }
      for (const id of calcs) expect(CALC_IDS).toContain(id);
    }
  });
});
