import { describe, expect, it } from 'vitest';

import branded from './fixtures/app-food-branded.json';
import foundation from './fixtures/app-food-foundation.json';
import srLegacy from './fixtures/app-food.json';
import notFound from './fixtures/app-not-found.json';
import generic from './fixtures/app-search-generic.json';
import search from './fixtures/app-search.json';
import { parseUsdaFood, parseUsdaSearch, usdaFoodPath, usdaSearchPath } from './usda';

/**
 * The fixtures are byte-for-byte copies of the web's `lib/foods/fixtures/app-*.json`, which the
 * web's `app-fixtures.test.ts` holds equal to its normaliser's output: a later recopy is a plain
 * copy, under the same names.
 */

describe('the proxy’s paths', () => {
  it('asks for the words and the food id, encoded', () => {
    expect(usdaSearchPath(' greek yogurt ')).toBe('/api/foods/search?q=greek%20yogurt');
    expect(usdaFoodPath('170903')).toBe('/api/foods/170903');
  });
});

describe('parseUsdaSearch', () => {
  it('reads a Branded hit for its serving, with its brand and macros', () => {
    expect(parseUsdaSearch(search)[2]).toEqual({
      source: 'usda',
      ref: '2038865',
      name: 'Greek yogurt',
      brand: 'Chobani',
      restaurant: false,
      amount: { grams: 150, text: '1 container' },
      kcal: 120,
      macros: { proteinG: 13, carbsG: 16.1, fatG: 0 },
      per100: null,
      servingG: null,
    });
  });

  it('reads every Branded hit of the web’s answer', () => {
    expect(parseUsdaSearch(search).map((f) => f.ref)).toEqual([
      '2035482',
      '373595',
      '2038865',
      '2475934',
      '2038866',
      '468388',
    ]);
  });

  it('reads Foundation, SR Legacy and FNDDS hits per 100 g, with no brand', () => {
    const foods = parseUsdaSearch(generic);
    expect(foods.map((f) => f.ref)).toEqual(['170903', '330137', '2705424', '171312']);
    expect(foods[0]).toMatchObject({
      brand: null,
      amount: { grams: 100, text: '100 g' },
      kcal: 73,
      macros: { proteinG: 10, carbsG: 3.9, fatG: 1.9 },
    });
  });

  // The web sends null for a macro USDA leaves out: unknown, never a 0.
  it('keeps a macro the hit leaves out as unknown, and still reads the hit', () => {
    const hit = { ...search.foods[0], proteinG: null, fatG: undefined };
    expect(parseUsdaSearch({ foods: [hit] })[0]).toMatchObject({
      kcal: 140,
      macros: { proteinG: null, carbsG: 21, fatG: null },
    });
  });

  // A proxy still answering with FatSecret's hits must not have them saved as USDA's.
  it('leaves out a hit that is not USDA’s or has no energy, and reads junk as nothing', () => {
    const [hit] = search.foods;
    const notUsda = { ...hit, source: 'fatsecret' };
    const noKcal = { ...hit, id: '1', kcal: null };
    expect(parseUsdaSearch({ foods: [notUsda, noKcal, hit] }).map((f) => f.ref)).toEqual([
      '2035482',
    ]);
    expect(parseUsdaSearch(null)).toEqual([]);
    expect(parseUsdaSearch({ foods: {} })).toEqual([]);
  });
});

describe('parseUsdaFood', () => {
  it('reads an SR Legacy food per 100 g, at its portion’s grams', () => {
    expect(parseUsdaFood(srLegacy)).toEqual({
      per100: { kcal: 73, proteinG: 10, carbsG: 3.9, fatG: 1.9, fiberG: 0 },
      servingG: 200,
    });
  });

  it('reads a Branded food at its label’s serving', () => {
    expect(parseUsdaFood(branded)).toEqual({
      per100: { kcal: 80, proteinG: 8.7, carbsG: 10.7, fatG: 0, fiberG: 0 },
      servingG: 150,
    });
  });

  it('reads a Foundation food’s unknown fiber as 0 (an own food carries no unknowns)', () => {
    expect(parseUsdaFood(foundation)).toEqual({
      per100: { kcal: 61, proteinG: 10.3, carbsG: 3.6, fatG: 0.4, fiberG: 0 },
      servingG: 156,
    });
  });

  it('saves nothing it would have to guess, nor anything not USDA’s', () => {
    const food = srLegacy.food;
    const noFat = { food: { ...food, per100: { ...food.per100, fatG: null } } };
    expect(parseUsdaFood(noFat)).toBeNull();
    expect(parseUsdaFood({ food: { ...food, source: 'fatsecret' } })).toBeNull();
    expect(parseUsdaFood(notFound)).toBeNull();
  });
});
