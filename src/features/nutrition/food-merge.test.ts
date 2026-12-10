import { describe, expect, it } from 'vitest';

import type { FoodLog } from '@/db/schema';

import { groupEntries, joined, joins, wholeCount } from './food-merge';

const at = new Date(2026, 11, 10, 8);

/** A slice of pizza (107 g) as the diary stores it, counted in slices unless said otherwise. */
const row = (id: string, over: Partial<FoodLog> = {}): FoodLog => ({
  id,
  userId: 'u-1',
  date: '2026-12-10',
  meal: 'lunch',
  foodId: 'pizza',
  name: 'Pizza',
  grams: 107,
  unitG: 107,
  kcal: 285,
  proteinG: 12.2,
  carbsG: 35.6,
  fatG: 10.4,
  fiberG: 2.5,
  createdAt: at,
  updatedAt: at,
  ...over,
});

describe('wholeCount', () => {
  it('counts the units an amount is a whole number of', () => {
    expect(wholeCount(214, 107)).toBe(2);
    // Each step stored to the tenth: 3 × 33.33 g reads as 99.99 g, not 100.
    expect(wholeCount(100, 33.33)).toBe(3);
    expect(wholeCount(150, 107)).toBeNull();
    expect(wholeCount(50, 107)).toBeNull();
    // Grams are no count.
    expect(wholeCount(214, 1)).toBeNull();
  });
});

describe('joins', () => {
  it('joins the same food counted in the same unit', () => {
    expect(joins(row('a'), row('b'))).toBe(true);
    expect(joins(row('a', { grams: 1, unitG: 1 }), row('b', { grams: 90, unitG: 1 }))).toBe(true);
  });

  it('keeps variants apart: another food, or the same food in another unit', () => {
    expect(joins(row('a'), row('b', { foodId: 'pizza-pepperoni' }))).toBe(false);
    expect(joins(row('a'), row('b', { grams: 100, unitG: 1 }))).toBe(false);
    expect(joins(row('a'), row('b', { grams: 214, unitG: 214 }))).toBe(false);
  });

  it('never joins a quick add, nor an amount of nothing', () => {
    const quick = { foodId: null, grams: null, unitG: null };
    expect(joins(quick, quick)).toBe(false);
    expect(joins(row('a', { grams: 0 }), row('b'))).toBe(false);
  });

  // Logged before units were kept: a whole number of the other's unit reads as it, else grams.
  it("reads an amount stored without a unit as the other's unit when it is a whole count of it", () => {
    expect(joins(row('a', { grams: 214, unitG: null }), row('b'))).toBe(true);
    expect(joins(row('a', { grams: 150, unitG: null }), row('b'))).toBe(false);
    expect(joins(row('a', { grams: 150, unitG: null }), row('b', { grams: 50, unitG: 1 }))).toBe(
      true,
    );
    expect(joins(row('a', { unitG: null }), row('b', { unitG: null }))).toBe(true);
  });
});

describe('joined', () => {
  it('sums the amounts and the snapshots, and keeps the unit', () => {
    expect(joined(row('a'), row('b'))).toEqual({
      grams: 214,
      unitG: 107,
      kcal: 570,
      proteinG: 24.4,
      carbsG: 71.2,
      fatG: 20.8,
      fiberG: 5,
    });
  });

  it('learns the unit from the add when the entry never said', () => {
    expect(joined(row('a', { unitG: null }), row('b')).unitG).toBe(107);
  });
});

describe('groupEntries', () => {
  // Two slices logged one at a time before entries joined: one row, "2 slices", at the first's place.
  it('reads the same food in the same unit in one meal as one entry', () => {
    const grouped = groupEntries([
      row('a'),
      row('salad', { foodId: 'salad', name: 'Salad', grams: 80, unitG: 1 }),
      row('b'),
    ]);
    expect(grouped.map((e) => [e.id, e.grams, e.kcal, e.merged])).toEqual([
      ['a', 214, 570, ['b']],
      ['salad', 80, 285, []],
    ]);
  });

  it('keeps meals, units and quick adds apart', () => {
    const quick = { foodId: null, name: 'Tacos', grams: null, unitG: null };
    const grouped = groupEntries([
      row('a'),
      row('b', { meal: 'dinner' }),
      row('c', { grams: 100, unitG: 1 }),
      row('q1', quick),
      row('q2', quick),
    ]);
    expect(grouped.map((e) => e.id)).toEqual(['a', 'b', 'c', 'q1', 'q2']);
    expect(grouped.every((e) => e.merged.length === 0)).toBe(true);
  });

  // A meal a newer build names reads as Other, so it joins an Other entry of the same food.
  it('groups within a meal as the diary files it', () => {
    const grouped = groupEntries([
      row('a', { meal: 'other' }),
      row('b', { meal: 'brunch' as FoodLog['meal'] }),
    ]);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].merged).toEqual(['b']);
  });
});
