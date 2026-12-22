import { describe, expect, it } from 'vitest';

import { EQUIPMENT_KEY } from './labels';
import { KIT_FILTERS, matchesFilters } from './exercise-filters';

const bench = {
  primaryMuscles: ['chest'],
  category: 'chest' as const,
  equipment: 'barbell' as const,
};

describe('the exercise list filters', () => {
  it('offers every kit but "other"', () => {
    expect([...KIT_FILTERS, 'other'].sort()).toEqual(Object.keys(EQUIPMENT_KEY).sort());
  });

  it('passes everything with no filter', () => {
    expect(matchesFilters(bench, undefined, undefined)).toBe(true);
    expect(matchesFilters({ ...bench, equipment: null }, undefined, undefined)).toBe(true);
  });

  it('keeps only the kit picked, together with the muscle', () => {
    expect(matchesFilters(bench, undefined, 'barbell')).toBe(true);
    expect(matchesFilters(bench, undefined, 'dumbbell')).toBe(false);
    expect(matchesFilters(bench, 'chest', 'barbell')).toBe(true);
    expect(matchesFilters(bench, 'quads', 'barbell')).toBe(false);
    expect(matchesFilters({ ...bench, equipment: null }, undefined, 'bodyweight')).toBe(false);
  });
});
