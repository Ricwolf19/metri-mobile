import { describe, expect, it } from 'vitest';

import { searchFoods, type Food } from './foods';
import {
  applyChoice,
  draftEntries,
  lookupQuery,
  measureOf,
  parseMealText,
  portionsOfFood,
  type FoodPortion,
  type MatchedItem,
  type MealTextCatalog,
  type MealTextItem,
} from './meal-text';

/**
 * A small catalogue of its own, so the parser is tested on what it does with a search and a
 * food's measures — never on whatever the shipped catalogue holds this week.
 */
const food = (id: string, name: string, servingG: number, kcal = 100): Food => ({
  id,
  name,
  servingG,
  source: 'catalog',
  kcal,
  proteinG: 10,
  carbsG: 10,
  fatG: 2,
  fiberG: 1,
});

const ES: Food[] = [
  food('egg', 'Huevo entero', 50, 143),
  food('egg-white', 'Clara de huevo', 33, 52),
  food('corn-tortilla', 'Tortilla de maíz', 30, 218),
  food('flour-tortilla', 'Tortilla de harina', 45, 304),
  food('cafe-leche', 'Café con leche', 240, 40),
  food('milk', 'Leche entera', 244, 61),
  food('rice-raw', 'Arroz blanco, crudo', 185, 365),
  food('rice-cooked', 'Arroz blanco, cocido', 158, 130),
  food('rice-pudding', 'Arroz con leche', 200, 120),
  food('chicken-cooked', 'Pechuga de pollo, cocida', 85, 165),
  food('chicken-raw', 'Pechuga de pollo, cruda', 113, 120),
  food('refried', 'Frijoles refritos', 130, 90),
  food('bread', 'Pan integral', 28, 250),
  food('avocado', 'Aguacate', 150, 160),
  food('oats', 'Avena, en seco', 40, 380),
  food('ham', 'Jamón, en rebanadas', 28, 145),
  food('tuna', 'Atún en agua', 85, 116),
  food('salmon-raw', 'Salmón, crudo', 85, 208),
  food('salmon-smoked', 'Salmón ahumado', 85, 117),
];

const EN: Food[] = [
  food('egg', 'Egg, whole', 50, 143),
  food('egg-white', 'Egg white', 33, 52),
  food('chicken-raw', 'Chicken breast, raw', 113, 120),
  food('chicken-cooked', 'Chicken breast, cooked', 85, 165),
  food('rice-raw', 'White rice, raw', 185, 365),
  food('rice-cooked', 'White rice, cooked', 158, 130),
  food('milk', 'Whole milk', 244, 61),
  food('chocolate', 'Dark chocolate', 28, 600),
  food('mac', 'Macaroni and cheese', 200, 160),
  food('cheddar', 'Cheddar cheese', 28, 403),
  food('banana', 'Banana', 118, 89),
  food('pb', 'Peanut butter', 32, 588),
];

const PORTIONS = new Map<string, FoodPortion[]>([
  ['egg', [{ measure: 'piece', grams: 50 }]],
  ['corn-tortilla', [{ measure: 'piece', grams: 30 }]],
  [
    'milk',
    [
      { measure: 'cup', grams: 244 },
      { measure: 'glass', grams: 250 },
    ],
  ],
  ['rice-raw', [{ measure: 'cup', grams: 185 }]],
  ['rice-cooked', [{ measure: 'cup', grams: 158 }]],
  ['bread', [{ measure: 'slice', grams: 28 }]],
  ['avocado', [{ measure: 'piece', grams: 150 }]],
  [
    'oats',
    [
      { measure: 'cup', grams: 81 },
      { measure: 'tbsp', grams: 5 },
    ],
  ],
  ['ham', [{ measure: 'slice', grams: 14 }]],
  ['tuna', [{ measure: 'can', grams: 140 }]],
  ['cheddar', [{ measure: 'slice', grams: 21 }]],
  ['banana', [{ measure: 'piece', grams: 118 }]],
  ['pb', [{ measure: 'tbsp', grams: 16 }]],
]);

const catalog = (foods: Food[], locale: 'en' | 'es'): MealTextCatalog => ({
  search: (q) => searchFoods(foods, q),
  portions: (f) => PORTIONS.get(f.id) ?? [],
  locale,
});

const es = (text: string, foods = ES) => parseMealText(text, catalog(foods, 'es'));
const en = (text: string) => parseMealText(text, catalog(EN, 'en'));

const only = (items: MealTextItem[]): MatchedItem => {
  expect(items).toHaveLength(1);
  const [item] = items;
  if (item.kind !== 'matched') throw new Error(`"${item.text}" found nothing`);
  return item;
};

/** Each item as "<food id> <grams> g", or "? <words>" when nothing was found. */
const summary = (items: MealTextItem[]): string[] =>
  items.map((i) => (i.kind === 'matched' ? `${i.food.id} ${i.amount.grams} g` : `? ${i.query}`));

describe('parseMealText', () => {
  it('reads the Spanish example into three drafts', () => {
    const items = es('2 huevos revueltos, 1 tortilla de maíz y un café con leche');
    expect(summary(items)).toEqual(['egg 100 g', 'corn-tortilla 30 g', 'cafe-leche 240 g']);
    expect(items.map((i) => i.text)).toEqual([
      '2 huevos revueltos',
      '1 tortilla de maíz',
      'un café con leche',
    ]);
    // "revueltos" found nothing: the egg is the closest match, and says so.
    const [eggs, tortilla, coffee] = items as MatchedItem[];
    expect(eggs.notes).toEqual(['partial']);
    expect(eggs.confidence).toBe('low');
    expect(eggs.query).toBe('huevos');
    expect(eggs.amount).toEqual({ by: 'measure', measure: 'piece', count: 2, grams: 100 });
    expect(eggs.alternatives.map((f) => f.id)).toContain('egg-white');
    expect(tortilla.confidence).toBe('high');
    expect(coffee.confidence).toBe('high');
    expect(coffee.amount).toEqual({ by: 'serving', count: 1, grams: 240 });
  });

  it('reads the English example: grams as said, a cup of the food', () => {
    const items = en('200 g chicken breast and a cup of rice');
    expect(summary(items)).toEqual(['chicken-cooked 200 g', 'rice-cooked 158 g']);
    const [chicken, rice] = items as MatchedItem[];
    expect(chicken.amount).toEqual({ by: 'grams', grams: 200 });
    expect(rice.amount).toEqual({ by: 'measure', measure: 'cup', count: 1, grams: 158 });
    expect(rice.confidence).toBe('high');
  });

  describe('where one food ends', () => {
    it('keeps a phrase the catalogue names whole', () => {
      expect(summary(es('arroz con leche'))).toEqual(['rice-pudding 200 g']);
      expect(summary(en('macaroni and cheese'))).toEqual(['mac 200 g']);
    });

    it('splits the joins it does not name', () => {
      expect(summary(es('arroz con pollo'))).toEqual(['rice-cooked 158 g', 'chicken-cooked 85 g']);
      expect(summary(en('eggs and banana'))).toEqual(['egg 50 g', 'banana 118 g']);
    });

    it('without the whole phrase, splits it and says what it could not find', () => {
      const noCoffee = ES.filter((f) => f.id !== 'cafe-leche');
      expect(summary(es('un café con leche', noCoffee))).toEqual(['? café', 'milk 244 g']);
    });

    it('starts a new food at a new amount, as dictation drops the commas', () => {
      expect(summary(es('2 huevos una tortilla de maíz y un vaso de leche'))).toEqual([
        'egg 100 g',
        'corn-tortilla 30 g',
        'milk 250 g',
      ]);
    });

    it('never splits an amount or a decimal comma', () => {
      expect(summary(es('1,5 tazas de arroz, 2 huevos'))).toEqual([
        'rice-cooked 237 g',
        'egg 100 g',
      ]);
      expect(summary(es('dos y medio tazas de leche'))).toEqual(['milk 610 g']);
      expect(summary(en('one and a half cups of milk'))).toEqual(['milk 366 g']);
    });

    it('reads one food through an article mid-phrase', () => {
      const item = only(es('pollo a la plancha'));
      expect(item.food.id).toBe('chicken-cooked');
      expect(item.notes).toEqual(['partial']);
    });

    it('splits on new lines, semicolons and full stops', () => {
      expect(summary(es('Dos huevos.\nAguacate; leche'))).toEqual([
        'egg 100 g',
        'avocado 150 g',
        'milk 244 g',
      ]);
    });

    it('skips what is said before the food', () => {
      const items = es('Comí 2 huevos y para el desayuno un aguacate');
      expect(items.map((i) => i.text)).toEqual(['2 huevos', 'un aguacate']);
      expect(es('Desayuno: 2 huevos').map((i) => i.text)).toEqual(['2 huevos']);
    });
  });

  describe('amounts', () => {
    it.each([
      ['media taza de avena', 'oats', 40.5],
      ['taza y media de arroz', 'rice-cooked', 237],
      ['1 1/2 tazas de arroz', 'rice-cooked', 237],
      ['dos tazas y media de arroz', 'rice-cooked', 395],
      ['1.5kg de arroz', 'rice-cooked', 1500],
      ['½ aguacate', 'avocado', 75],
      ['medio kilo de pechuga de pollo', 'chicken-cooked', 500],
      ['un cuarto de kilo de jamón', 'ham', 250],
      ['media docena de huevos', 'egg', 300],
      ['un par de huevos', 'egg', 100],
      ['250 ml de leche', 'milk', 250],
      ['1,500 ml de leche', 'milk', 1500],
      ['1 litro de leche', 'milk', 1000],
      ['2 rebanadas de pan integral', 'bread', 56],
      ['1 lata de atún', 'tuna', 140],
      ['3 cucharadas de avena', 'oats', 15],
      ['3 tortillas de maíz', 'corn-tortilla', 90],
      ['pechuga de pollo 200 g', 'chicken-cooked', 200],
      ['pechuga de pollo 200g', 'chicken-cooked', 200],
      ['huevos x3', 'egg', 150],
    ])('"%s" is %s, %s g', (text, id, grams) => {
      const item = only(es(text));
      expect(item.food.id).toBe(id);
      expect(item.amount.grams).toBe(grams);
    });

    it.each([
      ['half a banana', 'banana', 59],
      ['a couple of eggs', 'egg', 100],
      ['a quarter of a pound of cheddar', 'cheddar', 113.4],
      ['2 slices of cheddar', 'cheddar', 42],
      ['2 tbsp peanut butter', 'pb', 32],
      ['3 oz chicken breast', 'chicken-cooked', 85.1],
    ])('"%s" is %s, %s g', (text, id, grams) => {
      const item = only(en(text));
      expect(item.food.id).toBe(id);
      expect(item.amount.grams).toBe(grams);
    });

    it("counts a bare number in the food's pieces, else its servings", () => {
      expect(only(es('2 huevos')).amount).toEqual({
        by: 'measure',
        measure: 'piece',
        count: 2,
        grams: 100,
      });
      const flour = only(es('2 tortillas de harina'));
      expect(flour.amount).toEqual({ by: 'serving', count: 2, grams: 90 });
      expect(flour.notes).toEqual([]);
    });

    it('takes one when no amount is said: a piece, else a serving', () => {
      expect(only(es('aguacate')).amount).toEqual({
        by: 'measure',
        measure: 'piece',
        count: 1,
        grams: 150,
      });
      expect(only(es('frijoles refritos')).amount).toEqual({ by: 'serving', count: 1, grams: 130 });
    });

    it('says so when its unit has no size for the food', () => {
      const item = only(es('1 taza de frijoles refritos'));
      expect(item.amount).toEqual({ by: 'serving', count: 1, grams: 130 });
      expect(item.notes).toEqual(['unit']);
      expect(item.confidence).toBe('low');
    });

    it('gives a lone amount to the food before it', () => {
      const item = only(es('pechuga de pollo, 200 g'));
      expect(item.text).toBe('pechuga de pollo 200 g');
      expect(item.amount.grams).toBe(200);
    });
  });

  describe('finding the food', () => {
    it('reads a plural as its singular', () => {
      expect(only(en('3 eggs')).food.id).toBe('egg');
      expect(only(es('frijoles refritos')).food.id).toBe('refried');
    });

    it('takes the food as eaten unless the words say raw', () => {
      const rice = only(es('arroz'));
      expect(rice.food.id).toBe('rice-cooked');
      expect(rice.alternatives.map((f) => f.id)).toContain('rice-raw');
      expect(only(es('arroz crudo')).food.id).toBe('rice-raw');
      expect(only(en('chicken breast')).food.id).toBe('chicken-cooked');
      // Only a cooked twin moves up: smoked salmon is another food.
      expect(only(es('salmón')).food.id).toBe('salmon-raw');
    });

    it('finds part of the words at the end in English, at the start in Spanish', () => {
      const eggs = only(en('2 scrambled eggs'));
      expect(eggs.food.id).toBe('egg');
      expect(eggs.query).toBe('eggs');
      const milk = only(en('chocolate milk'));
      expect(milk.food.id).toBe('milk');
      expect(milk.alternatives.map((f) => f.id)).toContain('chocolate');
    });

    // "un vaso de agua" was Aguacate, "un té" Tempeh and "sal" Salsa, all with high confidence.
    it('never reads a word as the start of a longer one, and says when no name holds it', () => {
      expect(only(es('un vaso de agua')).food.id).not.toBe('avocado');
      // With nothing better to offer, the closest match is said to be one.
      const water = only(es('un vaso de agua', [food('avocado', 'Aguacate', 150, 160)]));
      expect(water.notes).toContain('partial');
      expect(water.confidence).toBe('low');
      const salt = only(es('sal', [...ES, food('salsa', 'Salsa verde', 30, 20)]));
      expect(salt.notes).toContain('partial');
      expect(salt.confidence).toBe('low');
      const drinks = [...ES, food('tempeh', 'Tempeh', 85, 190), food('tea', 'Té negro', 240, 2)];
      const tea = only(es('un té', drinks));
      expect(tea.food.id).toBe('tea');
      expect(tea.notes).toEqual([]);
    });

    it('returns words that find nothing as unmatched, never a guess', () => {
      const [item] = es('pizza hawaiana');
      expect(item).toMatchObject({ kind: 'unmatched', query: 'pizza hawaiana' });
      // A word an object would know is just a word.
      expect(es('constructor')[0].kind).toBe('unmatched');
    });

    it('offers at most three alternatives, never the match itself', () => {
      for (const item of es('huevo, arroz, leche, pollo')) {
        if (item.kind !== 'matched') throw new Error(item.text);
        expect(item.alternatives.length).toBeLessThanOrEqual(3);
        expect(item.alternatives.some((f) => f.id === item.food.id)).toBe(false);
      }
    });
  });

  it('gives every item its own key, and the food key survives a new amount', () => {
    const twice = es('1 huevo, 1 huevo');
    expect(new Set(twice.map((i) => i.key)).size).toBe(2);
    expect(es('2 huevos')[0].foodKey).toBe(es('3 huevos')[0].foodKey);
  });

  it('reads nothing from nothing', () => {
    expect(es('')).toEqual([]);
    expect(es('  ,  y ')).toEqual([]);
  });
});

describe('applyChoice', () => {
  const portions = (f: Food) => PORTIONS.get(f.id) ?? [];
  const egg = ES.find((f) => f.id === 'egg')!;
  const ham = ES.find((f) => f.id === 'ham')!;

  it('gives an unmatched item the food picked, at the amount its words said', () => {
    const [pizza] = es('2 pizzas');
    const item = applyChoice(pizza, { food: egg }, portions);
    expect(item).toMatchObject({ kind: 'matched', food: egg, confidence: 'high', notes: [] });
    expect(item.kind === 'matched' && item.amount.grams).toBe(100);
  });

  it('keeps the old match among the alternatives and drops the partial note', () => {
    const [eggs] = es('2 huevos revueltos');
    const item = applyChoice(eggs, { food: ham }, portions);
    if (item.kind !== 'matched') throw new Error('unmatched');
    expect(item.notes).toEqual([]);
    expect(item.alternatives[0].id).toBe('egg');
    expect(item.amount).toEqual({ by: 'serving', count: 2, grams: 56 });
  });

  it('takes typed grams over a guessed amount', () => {
    const [beans] = es('1 taza de frijoles refritos');
    const item = applyChoice(beans, { grams: 180 }, portions);
    expect(item).toMatchObject({
      amount: { by: 'grams', grams: 180 },
      notes: [],
      confidence: 'high',
    });
  });

  it('leaves an item alone with no choice, and an unmatched one with grams only', () => {
    const [pizza] = es('pizza');
    expect(applyChoice(pizza, undefined, portions)).toBe(pizza);
    expect(applyChoice(pizza, { grams: 100 }, portions).kind).toBe('unmatched');
  });
});

describe('draftEntries', () => {
  it('writes each matched draft as a snapshot of its food and skips the unmatched', () => {
    const entries = draftEntries(es('2 huevos, pizza'));
    expect(entries).toEqual([
      {
        foodId: 'egg',
        name: 'Huevo entero',
        grams: 100,
        // Two of its 50 g pieces: "2 huevos" joins the eggs logged one at a time.
        unitG: 50,
        kcal: 143,
        proteinG: 10,
        carbsG: 10,
        fatG: 2,
        fiberG: 1,
      },
    ]);
  });

  // The unit a count was said in is the food's own: the household portion that many of make the
  // grams, never a weight worked out; a weight said is grams.
  it('keeps the unit each amount was said in', () => {
    const rice = {
      ...ES.find((f) => f.id === 'rice-cooked')!,
      servingG: 100,
      portions: [{ text: '1 cup', grams: 158 }],
    };
    const foods = [rice, ...ES.filter((f) => f.id !== 'rice-cooked')];
    expect(draftEntries(es('2 tazas de arroz cocido', foods))[0]).toMatchObject({
      grams: 316,
      unitG: 158,
    });
    expect(draftEntries(es('200 g de arroz cocido', foods))[0]).toMatchObject({
      grams: 200,
      unitG: 1,
    });
  });
});

describe('lookupQuery', () => {
  it('stems what is typed, as the parser looks up', () => {
    expect(lookupQuery('Huevos revueltos')).toBe('huevo revuelto');
    expect(searchFoods(ES, lookupQuery('huevos'))[0].id).toBe('egg');
  });
});

describe('measureOf', () => {
  it.each([
    ['1 cup', 'cup'],
    ['1 taza', 'cup'],
    ['2 slices', 'slice'],
    ['1 tbsp', 'tbsp'],
    ['1 large', 'piece'],
    ['1 tortilla mediana', 'piece'],
    ['100 g', null],
    ['1 serving', null],
  ])('"%s" is %s', (label, measure) => {
    expect(measureOf(label)).toBe(measure);
  });
});

describe('portionsOfFood', () => {
  it("reads the catalogue's portions as one measure each, in grams for one of it", () => {
    const portions = portionsOfFood({
      portions: [
        { grams: 28, text: '1 slice' },
        { grams: 60, text: '1/2 cup' },
        { grams: 112, text: '2 slices' },
        { grams: 50, text: '1 large' },
        { grams: 100, text: '1 serving' },
      ],
    });
    expect(portions).toEqual([
      { measure: 'slice', grams: 28 },
      { measure: 'cup', grams: 120 },
      { measure: 'slice', grams: 56 },
      { measure: 'piece', grams: 50 },
    ]);
  });

  it('gives nothing for a food with no portions', () => {
    expect(portionsOfFood({})).toEqual([]);
  });
});
