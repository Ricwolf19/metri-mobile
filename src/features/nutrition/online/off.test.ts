import { describe, expect, it } from 'vitest';

import search from './fixtures/off-search.json';
import { OFF_SEARCH_URL, offSearchUrl, parseOffSearch } from './off';

describe('offSearchUrl', () => {
  it('asks for the words, in the app’s language first', () => {
    const url = new URL(offSearchUrl('Yogur Griego', 'es'));
    expect(`${url.origin}${url.pathname}`).toBe(OFF_SEARCH_URL);
    expect(url.searchParams.get('q')).toBe('yogur griego');
    expect(url.searchParams.get('langs')).toBe('es,en');
    expect(url.searchParams.get('fields')).toContain('nutriments');
    expect(new URL(offSearchUrl('greek yogurt', 'en')).searchParams.get('langs')).toBe('en,es');
  });

  it('sends the lifter’s words, never query syntax', () => {
    const q = new URL(offSearchUrl('pan "integral" OR (bimbo)*', 'es')).searchParams.get('q');
    expect(q).toBe('pan integral or bimbo');
  });
});

describe('parseOffSearch', () => {
  const foods = parseOffSearch(search, 'es');

  it('reads a product per 100 g, its energy shown for its serving', () => {
    expect(foods[0]).toEqual({
      source: 'off',
      ref: '7502209113275',
      name: 'Yogur Griego natural',
      brand: 'onei',
      restaurant: false,
      amount: { grams: 150, text: null },
      kcal: 177,
      macros: { proteinG: 15, carbsG: 9, fatG: 9 },
      per100: { kcal: 118, proteinG: 10, carbsG: 6, fatG: 6, fiberG: 0 },
      servingG: 150,
    });
  });

  it('reads energy given only in kJ, and a brand written as text', () => {
    expect(foods[1]).toMatchObject({
      name: 'Coca-Cola Sin Azúcar',
      brand: 'Coca-Cola',
      per100: { kcal: 0.4 },
      servingG: 600,
    });
  });

  it('leaves out a label it would have to guess, or that contradicts itself', () => {
    const names = foods.map((f) => f.name);
    // No fat stated.
    expect(names).not.toContain('Yogur sin grasa declarada');
    // 20 g of fat in a 43 kcal cola.
    expect(names).not.toContain('Coca Cola');
  });

  it('leaves out a product with no name, and anything that is not a product', () => {
    expect(foods.map((f) => f.ref)).toEqual(['7502209113275', '7501055300075', '7501000111206']);
  });

  it('takes the English name when there is no other, and a 5 kg serving as none', () => {
    expect(foods[2]).toMatchObject({
      name: 'Sliced white bread',
      brand: 'Bimbo',
      servingG: null,
      amount: { grams: 100, text: null },
      kcal: 266,
    });
  });

  it('reads junk as nothing', () => {
    expect(parseOffSearch(null, 'en')).toEqual([]);
    expect(parseOffSearch({ hits: 'x' }, 'en')).toEqual([]);
  });
});
