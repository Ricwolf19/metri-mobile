import { beforeAll, describe, expect, it, vi } from 'vitest';

import { fold } from '@/lib/text';

import {
  catalogFood,
  catalogFoods,
  catalogFoodsFor,
  isCatalogId,
  searchableFoods,
} from './catalog';
import { searchFoods, type Food } from './foods';
import { FOODS } from './foods.data';
import { portionEs } from './portions';

// Counts how often the FNDDS module is built, to hold the catalogue to loading it once and late.
const bulk = vi.hoisted(() => ({ calls: 0 }));
vi.mock('./fndds.data', async (importOriginal) => {
  const real = await importOriginal<typeof import('./fndds.data')>();
  return {
    fnddsRows: () => {
      bulk.calls += 1;
      return real.fnddsRows();
    },
  };
});

/**
 * Every slug the catalogue ever shipped before FNDDS (v1.27.0). `food_logs.foodId`, an export's
 * links and the meal ideas hold them: each must keep resolving, whatever the catalogue becomes.
 */
// prettier-ignore
const LEGACY_IDS = [
  'rice-white-raw', 'rice-white-cooked', 'rice-brown-raw', 'rice-brown-cooked', 'oats-raw',
  'pasta-raw', 'pasta-cooked', 'quinoa-raw', 'quinoa-cooked', 'bread-white', 'bread-whole',
  'tortilla-corn', 'tortilla-flour', 'potato-raw', 'potato-boiled', 'sweet-potato-raw',
  'corn-sweet', 'cornflakes', 'granola', 'chicken-breast-raw', 'chicken-breast-cooked',
  'chicken-thigh-raw', 'turkey-breast', 'beef-ground-90', 'beef-ground-80', 'beef-sirloin',
  'pork-loin', 'ham', 'bacon', 'salmon', 'tuna-canned', 'tilapia', 'shrimp', 'egg-whole',
  'egg-white', 'milk-whole', 'milk-lowfat', 'milk-skim', 'yogurt-greek', 'yogurt-plain',
  'cheese-fresco', 'cheese-panela', 'cheese-oaxaca', 'cheese-cheddar', 'cheese-mozzarella',
  'cottage', 'butter', 'cream', 'whey', 'beans-black-raw', 'beans-black-cooked',
  'beans-pinto-cooked', 'beans-refried', 'lentils-raw', 'lentils-cooked', 'chickpeas-cooked',
  'tofu', 'banana', 'apple', 'orange', 'strawberry', 'blueberry', 'mango', 'papaya', 'pineapple',
  'watermelon', 'grapes', 'lime', 'avocado', 'broccoli', 'spinach', 'lettuce', 'tomato', 'onion',
  'carrot', 'cucumber', 'bell-pepper', 'zucchini', 'nopal', 'mushroom', 'cauliflower',
  'green-beans', 'jalapeno', 'olive-oil', 'canola-oil', 'almonds', 'walnuts', 'peanuts',
  'peanut-butter', 'chia', 'flaxseed', 'sugar', 'honey', 'chocolate-dark', 'orange-juice', 'cola',
  'beer', 'salsa', 'mayonnaise', 'tortilla-chips', 'oats-cooked', 'bagel', 'asparagus', 'cabbage',
  'celery', 'eggplant', 'arugula', 'pumpkin', 'peas', 'beet', 'garlic', 'cilantro', 'kiwi',
  'cantaloupe', 'peach', 'raspberry', 'cream-cheese', 'ricotta', 'parmesan', 'gouda',
  'turkey-deli', 'salmon-smoked', 'cod', 'tuna-fresh', 'sardines', 'turkey-ground', 'pork-chop',
  'tempeh', 'edamame', 'soymilk', 'almond-milk', 'coconut-milk', 'hummus', 'soy-textured',
  'seitan', 'almond-butter', 'tahini', 'sesame', 'pumpkin-seeds', 'hemp-seeds', 'coconut-dried',
  'coconut-oil', 'maple-syrup', 'soy-sauce', 'vinegar-balsamic', 'cinnamon',
];

describe('loading', () => {
  // Runs first: nothing above has touched the catalogue yet.
  it('builds the FNDDS foods only when one is needed, and only once', () => {
    expect(catalogFood('banana')?.en).toBe('Banana');
    expect(isCatalogId('tortilla-corn')).toBe(true);
    expect(bulk.calls).toBe(0);
    expect(catalogFood('fndds-58100360')?.en).toBe('Chilaquiles');
    catalogFoods();
    catalogFoodsFor('es');
    expect(bulk.calls).toBe(1);
  });

  it('hands the search the same objects every time, so it folds their names once', () => {
    expect(catalogFoodsFor('en')).toBe(catalogFoodsFor('en'));
    expect(catalogFoodsFor('en')).not.toBe(catalogFoodsFor('es'));
  });

  // The search's index and its A to Z order are kept per list: a new list builds both again.
  it('hands every search the same list while the own foods read the same', () => {
    const own = (over: Partial<Food> = {}): Food => ({
      id: 'own-1',
      name: 'Licuado',
      servingG: 300,
      source: 'custom',
      kcal: 90,
      proteinG: 8,
      carbsG: 10,
      fatG: 2,
      fiberG: 1,
      ...over,
    });
    const first = searchableFoods([own()], 'en');
    // Read again from the database: new objects, the same food.
    expect(searchableFoods([own()], 'en')).toBe(first);
    expect(first[0].name).toBe('Licuado');
    expect(first).toHaveLength(1 + catalogFoodsFor('en').length);
    // An edited own food, one more, or another language: a new list.
    const edited = searchableFoods([own({ kcal: 120 })], 'en');
    expect(edited).not.toBe(first);
    expect(edited[0].kcal).toBe(120);
    expect(searchableFoods([own({ kcal: 120 }), own({ id: 'own-2' })], 'en')).toHaveLength(
      2 + catalogFoodsFor('en').length,
    );
    expect(searchableFoods([own()], 'es')[1]).toBe(catalogFoodsFor('es')[0]);
  });
});

describe('catalogue integrity', () => {
  it('still resolves every slug it ever shipped', () => {
    expect(LEGACY_IDS.filter((id) => !catalogFood(id))).toEqual([]);
    expect(LEGACY_IDS.filter((id) => !isCatalogId(id))).toEqual([]);
  });

  it('is thousands of foods with unique ids', () => {
    const all = catalogFoods();
    expect(all.length).toBeGreaterThan(5000);
    expect(new Set(all.map((f) => f.id)).size).toBe(all.length);
    expect(all.slice(0, FOODS.length)).toEqual(FOODS);
  });

  it('names every food in both languages', () => {
    expect(catalogFoods().filter((f) => !f.en.trim() || !f.es.trim())).toEqual([]);
  });

  it('has an energy value and plausible numbers per 100 g', () => {
    const off = catalogFoods().filter(
      (f) =>
        ![f.kcal, f.proteinG, f.carbsG, f.fatG, f.fiberG].every(
          (n) => Number.isFinite(n) && n >= 0,
        ) ||
        f.kcal > 902 ||
        f.proteinG + f.carbsG + f.fatG > 101 ||
        !(f.servingG > 0),
    );
    expect(off.map((f) => f.id)).toEqual([]);
  });

  it('leaves an unknown label value unknown, never a made-up 0', () => {
    for (const f of catalogFoods()) {
      for (const v of [f.sugarsG, f.satFatG, f.sodiumMg]) {
        expect(v === null || (Number.isFinite(v) && v >= 0)).toBe(true);
      }
    }
  });

  it('ships only household portions that read in Spanish too', () => {
    const portions = catalogFoods().flatMap((f) => f.portions.map((p) => ({ id: f.id, ...p })));
    expect(portions.length).toBeGreaterThan(10000);
    expect(portions.filter((p) => !(p.grams > 0) || portionEs(p.text) == null)).toEqual([]);
  });
});

describe('searchFoods over the whole catalogue', () => {
  let es: readonly Food[];
  let en: readonly Food[];
  beforeAll(() => {
    es = catalogFoodsFor('es');
    en = catalogFoodsFor('en');
  });
  const top = (foods: readonly Food[], q: string, n = 5) =>
    searchFoods(foods, q)
      .slice(0, n)
      .map((f) => f.name);

  // The owner's own searches, 2026-12-02: a FatSecret user types these.
  it('finds eggs for "huevos", a plural for the singular', () => {
    const names = top(es, 'huevos');
    expect(names.length).toBe(5);
    for (const name of names) expect(fold(name)).toMatch(/^huevo/);
  });

  it.each([
    ['chilaquiles', 'fndds-58100360'],
    ['pozole', 'fndds-28315150'],
    ['atole', 'fndds-92613010'],
  ])('finds "%s" first in Spanish', (q, id) => {
    expect(searchFoods(es, q)[0]?.id).toBe(id);
  });

  it('finds tamales and horchata in Spanish', () => {
    expect(fold(top(es, 'tamal')[0])).toMatch(/^tamal/);
    expect(fold(top(es, 'tamales')[0])).toMatch(/^tamal/);
    expect(top(es, 'horchata').every((n) => fold(n).includes('horchata'))).toBe(true);
  });

  it('finds egg and rice in English, the names starting with the word first', () => {
    for (const name of top(en, 'egg')) expect(fold(name)).toMatch(/^egg/);
    for (const name of top(en, 'rice')) expect(fold(name)).toMatch(/^rice/);
  });

  // A word typed is a word: "agua" listed Aguacate first, "water" Watermelon, "té" Tempeh.
  it('lists the names starting with the word whole first', () => {
    for (const name of top(es, 'agua')) expect(fold(name)).toMatch(/^agua(?![a-z])/);
    for (const name of top(en, 'water')) expect(fold(name)).toMatch(/^water(?![a-z])/);
    for (const name of top(es, 'té')) expect(fold(name)).toMatch(/^te(?![a-z])/);
  });

  it('answers in the other language after every match in the app language', () => {
    // "egg" is no Spanish word: the Spanish UI still finds the eggs, by their English name.
    const hits = searchFoods(es, 'egg');
    expect(hits.length).toBeGreaterThan(10);
    expect(fold(hits[0].alt ?? '')).toMatch(/^egg/);
    // And "huevos" in the English UI.
    expect(fold(searchFoods(en, 'huevos')[0]?.alt ?? '')).toMatch(/^huevo/);
    // A Spanish match comes before any match through the English names.
    const pan = searchFoods(es, 'pan');
    const firstAlt = pan.findIndex((f) => !fold(f.name).includes('pan'));
    expect(firstAlt === -1 || pan.slice(firstAlt).every((f) => !fold(f.name).includes('pan'))).toBe(
      true,
    );
  });

  it('reads the other language by whole words only: "pan" never brings "Spanish rice"', () => {
    expect(searchFoods(es, 'pan').some((f) => fold(f.alt ?? '').startsWith('spanish'))).toBe(false);
  });

  // A keystroke must not stall the sheet: 150 ms debounce, then this.
  it('searches five thousand foods fast enough for every keystroke', () => {
    const queries = ['h', 'hu', 'hue', 'huev', 'huevo', 'tortilla de', 'pollo asado', 'arroz', 'x'];
    searchFoods(es, 'warm');
    const start = performance.now();
    for (const q of queries) searchFoods(es, q);
    const perQuery = (performance.now() - start) / queries.length;
    expect(perQuery).toBeLessThan(50);
  });
});

/**
 * The search as it shipped before 2026-12-10 (a full scan, every name split and the hits sorted
 * on every keystroke), kept verbatim as the ranking's reference: the indexed, narrowing search
 * must answer EXACTLY as it did, food for food and in the same order.
 */
const REFERENCE_KEYS = new WeakMap<Food, { name: string; alt: string | null }>();
const referenceSearch = (foods: readonly Food[], query: string): Food[] => {
  // Folded once per food, as it always was.
  const keysOf = (food: Food) => {
    let k = REFERENCE_KEYS.get(food);
    if (!k) {
      k = { name: slowFold(food.name), alt: food.alt ? slowFold(food.alt) : null };
      REFERENCE_KEYS.set(food, k);
    }
    return k;
  };
  const slowFold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const split = /[\s,()/-]+/;
  const formsOf = (word: string): string[] => {
    const out = [word];
    if (word.length > 4 && word.endsWith('ces')) out.push(`${word.slice(0, -3)}z`);
    if (word.length > 4 && word.endsWith('es')) out.push(word.slice(0, -2));
    if (word.length > 3 && word.endsWith('s')) out.push(word.slice(0, -1));
    return out;
  };
  const matchTier = (name: string, phrase: string, first: string): number => {
    if (name === phrase) return 0;
    if (name.startsWith(phrase)) return /[a-z0-9]/.test(name[phrase.length] ?? '') ? 2 : 1;
    if (name.startsWith(first)) return 3;
    return name.split(split).some((w) => w.startsWith(first)) ? 4 : 5;
  };
  const words = slowFold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const forms = words.map(formsOf);
  const tierOf = (name: string): number => {
    const held = forms.map((f) => f.find((w) => name.includes(w)) ?? f[0]);
    return Math.min(
      matchTier(name, words.join(' '), words[0]),
      matchTier(name, held.join(' '), held[0]),
    );
  };
  const inName = (name: string) => forms.every((f) => f.some((w) => name.includes(w)));
  const inWords = (name: string) => {
    const parts = name.split(split);
    return forms.every((f) => f.some((w) => parts.some((p) => p.startsWith(w))));
  };
  const hits: { food: Food; name: string; tier: number }[] = [];
  for (const food of foods) {
    const { name, alt } = keysOf(food);
    if (inName(name)) hits.push({ food, name, tier: tierOf(name) });
    else if (alt && inWords(alt)) hits.push({ food, name: alt, tier: 6 + tierOf(alt) });
  }
  const mine = (f: Food) => Number(f.source === 'custom');
  const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return hits
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        mine(b.food) - mine(a.food) ||
        a.name.length - b.name.length ||
        byText(a.name, b.name),
    )
    .map(({ food }) => food);
};

/** Every prefix of a phrase, as it is typed: "pan" → "p", "pa", "pan". */
const typed = (phrase: string): string[] =>
  Array.from({ length: phrase.length }, (_, i) => phrase.slice(0, i + 1));

describe('the indexed search against the reference', () => {
  let es: readonly Food[];
  let en: readonly Food[];
  beforeAll(() => {
    es = catalogFoodsFor('es');
    en = catalogFoodsFor('en');
  });
  const ids = (foods: readonly Food[]) => foods.map((f) => f.id);
  /** Both searches' answers for `q`, compared as one line each: thousands of ids per keystroke. */
  const agrees = (foods: readonly Food[], q: string) => {
    const fast = ids(searchFoods(foods, q)).join(' ');
    const slow = ids(referenceSearch(foods, q)).join(' ');
    // The query rides along, so a failure names the keystroke.
    expect({ q, same: fast === slow }).toEqual({ q, same: true });
  };
  /** The reference scans everything: on a loaded machine these take seconds. */
  const SLOW_TEST_MS = 30_000;

  // Typed in order, so every query that types on narrows from the one before it; then deleted
  // back, which must look through the whole list again.
  const SESSIONS = [
    'huevos revueltos',
    'pollo asado',
    'tortilla de maiz',
    'arroz con leche',
    'agua',
    'te verde',
    'nueces',
    'tamales',
    'chiles rellenos',
    'cafe con leche',
    'egg whites',
    'rice brown',
    'water',
    'licuado platano',
    'pan dulce',
    'frijoles',
  ];

  it.each(['es', 'en'] as const)(
    'ranks every keystroke exactly as before, in %s',
    (locale) => {
      const foods = locale === 'es' ? es : en;
      for (const phrase of SESSIONS) {
        const keys = typed(phrase);
        for (const q of [...keys, ...keys.slice(0, -1).reverse()]) agrees(foods, q);
      }
    },
    SLOW_TEST_MS,
  );

  // A plural reads as its singular, so typing on can FIND more: "nuec" finds no "Pan de nuez",
  // "nueces" does. Narrowing from the shorter word's hits would have lost them.
  it('finds what a longer word adds through its singular', () => {
    const holds = (q: string) => searchFoods(es, q).some((f) => fold(f.name) === 'pan de nuez');
    expect(holds('nuec')).toBe(false);
    expect(holds('nueces')).toBe(true);
  });

  it("puts the lifter's own foods first in a tier, as before, from any list", () => {
    const own = (id: string, name: string): Food => ({
      id,
      name,
      source: 'custom',
      servingG: 100,
      kcal: 100,
      proteinG: 1,
      carbsG: 1,
      fatG: 1,
      fiberG: 0,
    });
    const foods = [own('m1', 'Huevo con chorizo'), own('m2', 'Tortilla de harina'), ...es];
    for (const q of ['huevo', 'h', 'tortilla', 'tortilla de', 'harina', 'egg']) agrees(foods, q);
    expect(ids(searchFoods(foods, 'huevo')).slice(0, 1)).toEqual(['m1']);
  });

  // Several word lists from the catalogue's own names, typed out in both languages.
  it(
    'agrees on names taken from the catalogue itself',
    () => {
      for (const foods of [es, en]) {
        for (let i = 0; i < foods.length; i += 257) {
          const phrase = fold(foods[i].name)
            .split(/[\s,()]+/)
            .slice(0, 2)
            .join(' ');
          for (const q of typed(phrase)) agrees(foods, q);
        }
      }
    },
    SLOW_TEST_MS,
  );

  // The owner's "not optimised" (2026-12-10): no sort and no split on a keystroke.
  it(
    'types a word in a fraction of the time the full scan took',
    () => {
      const queries = SESSIONS.slice(0, 6).flatMap(typed);
      searchFoods(es, 'warm');
      referenceSearch(es, 'warm');
      let start = performance.now();
      for (const q of queries) referenceSearch(es, q);
      const slow = performance.now() - start;
      start = performance.now();
      for (const q of queries) searchFoods(es, q);
      const fast = performance.now() - start;
      expect(fast).toBeLessThan(slow);
      expect(fast / queries.length).toBeLessThan(10);
    },
    SLOW_TEST_MS,
  );
});
