import { describe, expect, it } from 'vitest';

import {
  fileHasContent,
  mealKey,
  planFoodImport,
  planWrites,
  readFoodFile,
  recipeKey,
  type FoodFile,
} from './food-import';
import { FOODS_EXAMPLE } from './foods-prompt';

const TODAY = '2026-12-02';

const read = (value: unknown): FoodFile => {
  const result = readFoodFile(typeof value === 'string' ? value : JSON.stringify(value), TODAY);
  if (!result.ok) throw new Error(`expected a file, got ${result.reason}`);
  return result.file;
};

const counter = () => {
  let n = 0;
  return () => `new-${(n += 1)}`;
};

const INGREDIENT = { food: 'Oats', grams: 60, kcal: 227, protein_g: 8, carbs_g: 40, fat_g: 4 };

describe('the foods and recipes file', () => {
  // The prompt ends on this file: it must import whole, or the prompt teaches a broken shape.
  it("reads the prompt's own example, a food and a recipe, nothing refused", () => {
    const file = read(FOODS_EXAMPLE);
    expect(file.invalidRows).toEqual([]);
    expect(file.foods).toEqual([
      {
        id: 'file-food-1',
        name: 'Corn tortillas',
        kcal: 218,
        proteinG: 5.7,
        carbsG: 44.6,
        fatG: 2.9,
        fiberG: 6.3,
        servingG: 30,
      },
    ]);
    expect(file.recipes).toHaveLength(1);
    expect(file.recipes[0]).toMatchObject({ row: 2, name: 'Turkey tacos', servings: 2 });
    // Five tortillas take their values from the file's own food; two eggs from their own.
    expect(file.recipes[0].items.map((i) => [i.name, i.grams, i.unitG, i.kcal])).toEqual([
      ['Corn tortillas', 150, 30, 327],
      ['Turkey breast, raw', 300, null, 342],
      ['Eggs', 100, 50, 143],
    ]);
  });

  it('reads an amount said one way, and refuses two that disagree', () => {
    const oats = { food: 'Oats', kcal_100g: 379 };
    const recipe = (name: string, more: object) => ({
      name,
      servings: 1,
      ingredients: [{ ...oats, ...more }],
    });
    const file = read({
      recipes: [
        recipe('Counted', { count: 2, unit_g: 40 }),
        recipe('Weighed pieces', { count: 2, grams: 90 }),
        recipe('Both agree', { count: 3, unit_g: 33.3, grams: 100 }),
        recipe('Both disagree', { count: 2, unit_g: 40, grams: 200 }),
        recipe('Nobody weighed it', { count: 2 }),
      ],
    });
    expect(file.recipes.map((r) => [r.name, r.items[0].grams, r.items[0].unitG])).toEqual([
      ['Counted', 80, 40],
      ['Weighed pieces', 90, 45],
      ['Both agree', 99.9, 33.3],
    ]);
    expect(file.invalidRows).toEqual([4, 5]);
  });

  it('takes the values of a catalogue food named exactly, and never of a near one', () => {
    const file = read({
      recipes: [
        { name: 'Known', servings: 1, ingredients: [{ food: 'white rice, RAW', grams: 100 }] },
        { name: 'Near', servings: 1, ingredients: [{ food: 'White rice', grams: 100 }] },
      ],
    });
    expect(file.recipes.map((r) => r.name)).toEqual(['Known']);
    expect(file.recipes[0].items[0].kcal).toBeGreaterThan(300);
    expect(file.invalidRows).toEqual([2]);
  });

  it('reads a food whatever the label calls its keys, its serving 100 g when unsaid', () => {
    const file = read({
      foods: [{ nombre: 'Yogur', kcal: 61, 'Proteína (100 g)': 3.5, carbs: 4.7, fat_100g: 3.3 }],
    });
    expect(file.foods).toEqual([
      expect.objectContaining({
        name: 'Yogur',
        kcal: 61,
        proteinG: 3.5,
        carbsG: 4.7,
        servingG: 100,
      }),
    ]);
  });

  it('refuses a recipe with an unweighed or unreadable ingredient, naming its row', () => {
    const file = read({
      metri: 'foods',
      version: 1,
      foods: [{ name: 'Bar', kcal_100g: 400 }],
      recipes: [
        { name: 'Porridge', servings: 2, ingredients: [INGREDIENT] },
        { name: 'No weight', servings: 2, ingredients: [{ ...INGREDIENT, grams: undefined }] },
        { name: 'Bad kcal', servings: 2, ingredients: [{ ...INGREDIENT, kcal: 'lots' }] },
        { name: 'No servings', ingredients: [INGREDIENT] },
        { name: 'Empty', servings: 1, ingredients: [] },
        { name: 'Huge pot', servings: 101, ingredients: [INGREDIENT] },
      ],
    });
    expect(file.foods).toHaveLength(1);
    expect(file.recipes.map((r) => r.name)).toEqual(['Porridge']);
    // Foods first, then recipes, in one count.
    expect(file.invalidRows).toEqual([3, 4, 5, 6, 7]);
  });

  it("answers a newer metri's file as a version to update for", () => {
    expect(readFoodFile(JSON.stringify({ version: 2, foods: [] }), TODAY)).toEqual({
      ok: false,
      reason: 'version',
    });
  });

  it('holds content with only a recipe, and writes it', () => {
    const file = read({ recipes: [{ name: 'Porridge', servings: 2, ingredients: [INGREDIENT] }] });
    expect(fileHasContent(file)).toBe(true);
    const plan = planFoodImport(file, [], [], counter());
    expect(planWrites(plan)).toBe(true);
    expect(plan.recipes).toEqual([expect.objectContaining({ name: 'Porridge', foodId: 'new-1' })]);
  });
});

describe('planning the shortcuts', () => {
  const EXPORT = {
    app: 'metri',
    exportVersion: 10,
    data: {
      customFoods: [
        { id: 'f-tinga', name: 'Tinga', kcal: 120, servingG: 200 },
        { id: 'f-bar', name: 'Bar', kcal: 400, servingG: 60 },
      ],
      foodLogs: [
        {
          date: '2026-12-01',
          meal: 'lunch',
          name: 'Tinga',
          grams: 200,
          kcal: 240,
          foodId: 'f-tinga',
        },
      ],
      recipes: [{ id: 'r-1', name: 'Tinga', servings: 4, cookedG: 800, foodId: 'f-tinga' }],
      recipeItems: [
        { recipeId: 'r-1', orderIndex: 1, name: 'Oil', grams: 15, kcal: 133 },
        { recipeId: 'r-1', orderIndex: 0, name: 'Chicken', grams: 500, kcal: 600 },
      ],
      savedMeals: [{ id: 'm-1', name: 'Usual' }],
      savedMealItems: [
        { savedMealId: 'm-1', name: 'Bar', grams: 60, kcal: 240, foodId: 'f-bar' },
        { savedMealId: 'm-1', name: 'Coffee', grams: null, kcal: 5 },
      ],
      foodFavorites: [
        { foodId: 'f-tinga' },
        { foodId: 'oats-raw' },
        // A star on a food the file does not hold drops quietly.
        { foodId: 'gone' },
      ],
    },
  };

  it('reads the recipes in their order, the saved meals and the stars of an export', () => {
    const file = read(EXPORT);
    expect(file.invalidRows).toEqual([]);
    expect(file.recipes[0]).toMatchObject({ foodId: 'f-tinga', servings: 4, cookedG: 800 });
    expect(file.recipes[0].items.map((i) => i.name)).toEqual(['Chicken', 'Oil']);
    expect(file.meals).toEqual([
      expect.objectContaining({ name: 'Usual', items: [expect.anything(), expect.anything()] }),
    ]);
    expect(file.favorites).toEqual(['f-tinga', 'oats-raw']);
  });

  it('gives a recipe its own new food, and points the diary and the stars at it', () => {
    const plan = planFoodImport(read(EXPORT), [], [], counter());
    // The recipe's food is the recipe's to write: never a plain own food as well.
    expect(plan.foods.map((f) => f.name)).toEqual(['Bar']);
    const [recipe] = plan.recipes;
    expect(recipe.foodId).toBe('new-2');
    expect(plan.entries[0].foodId).toBe('new-2');
    expect(plan.favorites).toEqual(['new-2', 'oats-raw']);
    expect(plan.meals[0].items[0].foodId).toBe('new-1');
  });

  it('reuses what the lifter already holds, so a re-import adds nothing', () => {
    const file = read(EXPORT);
    const held = {
      recipes: [{ key: recipeKey(file.recipes[0]), foodId: 'mine-tinga' }],
      meals: [mealKey(file.meals[0])],
      favorites: ['mine-tinga', 'oats-raw'],
    };
    const own = [
      {
        id: 'mine-bar',
        name: 'Bar',
        kcal: 400,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fiberG: 0,
        servingG: 60,
      },
    ];
    const plan = planFoodImport(file, [], own, counter(), [], held);
    expect(plan.recipes).toEqual([]);
    expect(plan.meals).toEqual([]);
    expect(plan.favorites).toEqual([]);
    expect(plan.foods).toEqual([]);
    // The diary entry still links to the recipe's food on the device.
    expect(plan.entries[0].foodId).toBe('mine-tinga');
  });

  it("collapses the file's own twin recipes into one", () => {
    const recipe = { name: 'Porridge', servings: 2, ingredients: [INGREDIENT] };
    const plan = planFoodImport(read({ recipes: [recipe, recipe] }), [], [], counter());
    expect(plan.recipes).toHaveLength(1);
  });
});
