import { describe, expect, it } from 'vitest';

import { fsFoodPath, fsSearchPath, parseFsFood, parseFsSearch } from './fatsecret';
import food from './fixtures/fs-food.json';
import search from './fixtures/fs-search.json';

/** The fixtures are the web proxy's own output (its `lib/foods/normalize.ts`). */

describe('the proxy’s paths', () => {
  it('asks for the words and the food id, encoded', () => {
    expect(fsSearchPath(' big mac ')).toBe('/api/foods/search?q=big%20mac');
    expect(fsFoodPath('6779')).toBe('/api/foods/6779');
  });
});

describe('parseFsSearch', () => {
  it('reads a restaurant’s food for its serving, with its brand and flag', () => {
    expect(parseFsSearch(search)[0]).toEqual({
      source: 'fatsecret',
      ref: '6779',
      name: 'Big Mac',
      brand: "McDonald's",
      restaurant: true,
      amount: { grams: null, text: '1 sandwich' },
      kcal: 590,
      per100: null,
      servingG: null,
    });
  });

  it('knows the grams when the serving is a weight', () => {
    expect(parseFsSearch(search)[1]).toMatchObject({
      brand: null,
      restaurant: false,
      amount: { grams: 100, text: '100g' },
    });
  });

  it('leaves out a hit it cannot read, and reads junk as nothing', () => {
    expect(parseFsSearch(search)).toHaveLength(2);
    expect(parseFsSearch(null)).toEqual([]);
    expect(parseFsSearch({ foods: {} })).toEqual([]);
  });
});

describe('parseFsFood', () => {
  it('reads per 100 g and the serving’s grams', () => {
    expect(parseFsFood(food)).toEqual({
      per100: { kcal: 269.4, proteinG: 11.4, carbsG: 21, fatG: 15.5, fiberG: 1.4 },
      servingG: 219,
    });
  });

  it('reads an unknown fiber as 0, as an own food holds it', () => {
    const noFiber = { food: { ...food.food, per100: { ...food.food.per100, fiberG: null } } };
    expect(parseFsFood(noFiber)?.per100.fiberG).toBe(0);
  });

  it('saves nothing it would have to guess', () => {
    const noFat = { food: { ...food.food, per100: { ...food.food.per100, fatG: null } } };
    expect(parseFsFood(noFat)).toBeNull();
    expect(parseFsFood({ error: 'not_found' })).toBeNull();
  });
});
