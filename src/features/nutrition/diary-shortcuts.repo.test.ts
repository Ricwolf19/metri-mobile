import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  customFoods,
  foodFavorites,
  foodLogs,
  recipeItems,
  recipes,
  savedMealItems,
  savedMeals,
  syncDeletions,
  type FoodLog,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { copyEntries } = await import('./food-copy.repo');
const { favoriteQuery, favoritesQuery, setFavorite } = await import('./favorites.repo');
const { createSavedMeal, deleteSavedMeal, lineOf, savedMealItemsQuery, updateSavedMeal } =
  await import('./saved-meals.repo');
const { deleteRecipe, recipeItemsQuery, saveRecipe, writeRecipe } = await import('./recipes.repo');
const { addEntry, createCustomFood, deleteCustomFood, replaceEntries } =
  await import('./food-log.repo');
const { foodsFileText, importFoodFile, previewFoodImport } = await import('./food-data.repo');
const { readFoodFile } = await import('./food-import');
const { FOODS_EXAMPLE } = await import('./foods-prompt');
const { buildExport } = await import('@/features/plan/export-data');

const A = 'u-a';
const B = 'u-b';

const entry = (over: Partial<FoodLog> = {}) =>
  addEntry(A, {
    date: '2026-12-01',
    meal: 'breakfast',
    foodId: 'oats-raw',
    name: 'Rolled oats',
    grams: 60,
    kcal: 227,
    proteinG: 8,
    carbsG: 40,
    fatG: 4,
    fiberG: 6,
    ...over,
  });

/** A weighed line counted in a unit of `unitG`, its numbers made up. */
const lineAt = (grams: number, unitG: number) => ({
  foodId: null,
  name: `Food at ${grams}`,
  grams,
  unitG,
  kcal: 100,
  proteinG: 1,
  carbsG: 1,
  fatG: 1,
  fiberG: 0,
});

const BAR = { kcal: 400, proteinG: 30, carbsG: 40, fatG: 10, fiberG: 0, servingG: 60 };

const diaryOn = (date: string) =>
  db
    .select()
    .from(foodLogs)
    .where(eq(foodLogs.date, date))
    .all()
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

beforeEach(() => {
  for (const table of [
    foodLogs,
    foodFavorites,
    savedMeals,
    savedMealItems,
    recipes,
    recipeItems,
    customFoods,
    syncDeletions,
  ]) {
    db.delete(table).run();
  }
});

describe('copyEntries', () => {
  it('copies an entry to several days, into its own meal, as new rows', () => {
    const source = entry();
    expect(copyEntries(A, [source], ['2026-12-03', '2026-12-02'])).toBe(2);

    for (const date of ['2026-12-02', '2026-12-03']) {
      const [copy] = diaryOn(date);
      expect(copy).toMatchObject({
        userId: A,
        meal: 'breakfast',
        foodId: 'oats-raw',
        grams: 60,
        kcal: 227,
        fiberG: 6,
      });
      expect(copy.id).not.toBe(source.id);
    }
    // The source stays where it was.
    expect(diaryOn('2026-12-01')).toHaveLength(1);
  });

  it('keeps a meal and a day in the order they were logged, each in its meal', () => {
    const day = [
      entry({ name: 'Oats' }),
      entry({ name: 'Milk', foodId: null, grams: null }),
      entry({ meal: 'lunch', name: 'Rice' }),
    ];
    copyEntries(A, day, ['2026-12-02']);
    expect(diaryOn('2026-12-02').map((e) => [e.meal, e.name, e.grams])).toEqual([
      ['breakfast', 'Oats', 60],
      ['breakfast', 'Milk', null],
      ['lunch', 'Rice', 60],
    ]);
  });

  // A day copied onto one that holds the same food in the same unit grows that entry
  // (`food-merge.ts`): "Same as yesterday" twice is two of each, never two rows of each.
  it('grows the entry a meal already holds of the same food in the same unit', () => {
    const egg = { foodId: 'egg', name: 'Egg', grams: 50, unitG: 50, kcal: 72 };
    const source = entry(egg);
    entry({ ...egg, date: '2026-12-02' });
    entry({ ...egg, date: '2026-12-02', grams: 30, unitG: 1, kcal: 43 });
    copyEntries(A, [source], ['2026-12-02']);
    expect(diaryOn('2026-12-02').map((e) => [e.grams, e.unitG, e.kcal])).toEqual([
      [100, 50, 144],
      [30, 1, 43],
    ]);
  });

  it('writes nothing for no days or no entries, and a day picked twice once', () => {
    expect(copyEntries(A, [entry()], [])).toBe(0);
    expect(copyEntries(A, [], ['2026-12-02'])).toBe(0);
    expect(copyEntries(A, [entry()], ['2026-12-02', '2026-12-02'])).toBe(1);
  });
});

describe('favourites', () => {
  it('stars a food once, per lifter, newest first, and unstars it', () => {
    setFavorite(A, 'oats-raw', true);
    setFavorite(A, 'oats-raw', true);
    setFavorite(A, 'rice-white-cooked', true);
    setFavorite(B, 'banana', true);

    expect(
      favoritesQuery(A)
        .all()
        .map((f) => f.foodId),
    ).toHaveLength(2);
    expect(favoriteQuery(A, 'oats-raw').all()).toHaveLength(1);
    expect(favoriteQuery(A, 'banana').all()).toHaveLength(0);

    setFavorite(A, 'oats-raw', false);
    expect(
      favoritesQuery(A)
        .all()
        .map((f) => f.foodId),
    ).toEqual(['rice-white-cooked']);
    // Local only: an unstar leaves no tombstone for sync.
    expect(db.select().from(syncDeletions).all()).toEqual([]);
  });
});

describe('own foods', () => {
  // A star on a deleted food was left behind: History showed nothing for it, the export kept it.
  it('takes its star with it when deleted', () => {
    const food = createCustomFood(A, {
      name: 'Shake',
      kcal: 80,
      proteinG: 15,
      carbsG: 3,
      fatG: 1,
      fiberG: 0,
      servingG: 300,
    });
    setFavorite(A, food.id, true);
    setFavorite(A, 'oats-raw', true);
    deleteCustomFood(food.id);
    expect(
      favoritesQuery(A)
        .all()
        .map((f) => f.foodId),
    ).toEqual(['oats-raw']);
  });
});

describe('saved meals', () => {
  it('saves a meal with its foods as logged, edits it whole, and deletes it alone', () => {
    const logged = [entry({ name: 'Oats' }), entry({ name: 'Coffee', grams: null, kcal: 5 })];
    const id = createSavedMeal(A, 'My breakfast', logged);

    const items = () => savedMealItemsQuery(A).all();
    expect(items().map(lineOf)).toEqual(
      logged.map((e) => ({
        foodId: e.foodId,
        name: e.name,
        grams: e.grams,
        unitG: e.unitG,
        kcal: e.kcal,
        proteinG: e.proteinG,
        carbsG: e.carbsG,
        fatG: e.fatG,
        fiberG: e.fiberG,
      })),
    );

    updateSavedMeal(A, id, 'Light breakfast', [{ ...lineOf(items()[1]) }]);
    expect(db.select().from(savedMeals).all()).toMatchObject([{ name: 'Light breakfast' }]);
    expect(items().map((i) => i.name)).toEqual(['Coffee']);

    deleteSavedMeal(A, id);
    expect(db.select().from(savedMeals).all()).toEqual([]);
    expect(items()).toEqual([]);
    // What was logged from the diary is untouched.
    expect(diaryOn('2026-12-01')).toHaveLength(2);
  });

  it("never touches another lifter's saved meal", () => {
    const id = createSavedMeal(B, 'Theirs', [entry({ name: 'Oats' })]);
    updateSavedMeal(A, id, 'Mine now', []);
    deleteSavedMeal(A, id);
    expect(db.select().from(savedMeals).all()).toMatchObject([{ userId: B, name: 'Theirs' }]);
    expect(
      savedMealItemsQuery(B)
        .all()
        .map((i) => i.name),
    ).toEqual(['Oats']);
    // Nor are A's foods written into it.
    expect(savedMealItemsQuery(A).all()).toEqual([]);
  });
});

describe('recipes', () => {
  const INGREDIENTS = [
    {
      foodId: null,
      name: 'Chicken',
      grams: 500,
      kcal: 825,
      proteinG: 155,
      carbsG: 0,
      fatG: 18,
      fiberG: 0,
    },
    {
      foodId: 'oil',
      name: 'Oil',
      grams: 15,
      kcal: 133,
      proteinG: 0,
      carbsG: 0,
      fatG: 15,
      fiberG: 0,
    },
  ];

  it('logs through an own food it writes from the ingredients', () => {
    const id = saveRecipe(A, null, {
      name: 'Tinga',
      servings: 4,
      cookedG: 400,
      items: INGREDIENTS,
    });
    const [recipe] = db.select().from(recipes).all();
    expect(recipe).toMatchObject({ id, userId: A, name: 'Tinga', servings: 4, cookedG: 400 });
    const [food] = db.select().from(customFoods).all();
    // 958 kcal in a 400 g pot: 239.5 per 100 g, a serving of 100 g.
    expect(food).toMatchObject({ id: recipe.foodId, userId: A, name: 'Tinga', servingG: 100 });
    expect(food.kcal).toBe(239.5);
    expect(
      recipeItemsQuery(A, id)
        .all()
        .map((i) => i.name),
    ).toEqual(['Chicken', 'Oil']);
  });

  it('rewrites its food and ingredients on every save, keeping the same food', () => {
    const id = saveRecipe(A, null, {
      name: 'Tinga',
      servings: 4,
      cookedG: null,
      items: INGREDIENTS,
    });
    const [before] = db.select().from(customFoods).all();
    saveRecipe(A, id, {
      name: 'Chicken tinga',
      servings: 2,
      cookedG: null,
      items: INGREDIENTS.slice(0, 1),
    });

    const foods = db.select().from(customFoods).all();
    expect(foods).toHaveLength(1);
    expect(foods[0]).toMatchObject({
      id: before.id,
      name: 'Chicken tinga',
      servingG: 250,
      kcal: 165,
    });
    expect(recipeItemsQuery(A, id).all()).toHaveLength(1);
  });

  it('makes its food again when that food was deleted', () => {
    const id = saveRecipe(A, null, {
      name: 'Tinga',
      servings: 4,
      cookedG: null,
      items: INGREDIENTS,
    });
    db.delete(customFoods).run();
    saveRecipe(A, id, { name: 'Tinga', servings: 4, cookedG: null, items: INGREDIENTS });
    const [food] = db.select().from(customFoods).all();
    expect(db.select().from(recipes).all()[0].foodId).toBe(food.id);
  });

  it("deletes the recipe with its food and the food's star, recording the food's deletion", () => {
    const id = saveRecipe(A, null, {
      name: 'Tinga',
      servings: 4,
      cookedG: null,
      items: INGREDIENTS,
    });
    const [{ foodId }] = db.select().from(recipes).all();
    setFavorite(A, foodId!, true);
    const logged = entry({ foodId, name: 'Tinga' });

    deleteRecipe(A, id);
    expect(db.select().from(recipes).all()).toEqual([]);
    expect(db.select().from(recipeItems).all()).toEqual([]);
    expect(db.select().from(customFoods).all()).toEqual([]);
    expect(db.select().from(foodFavorites).all()).toEqual([]);
    // The own food is synced: its delete is a tombstone. The recipe tables are local only.
    expect(
      db
        .select()
        .from(syncDeletions)
        .all()
        .map((d) => [d.tableName, d.rowId]),
    ).toEqual([['custom_foods', foodId]]);
    // What was eaten stays eaten.
    expect(diaryOn('2026-12-01').map((e) => e.id)).toEqual([logged.id]);
  });

  it("never rewrites another lifter's food, even under its id", () => {
    const theirs = createCustomFood(B, {
      name: 'Their soup',
      kcal: 50,
      proteinG: 2,
      carbsG: 6,
      fatG: 1,
      fiberG: 1,
      servingG: 250,
    });
    const id = db.transaction((tx) =>
      writeRecipe(
        tx,
        A,
        { name: 'Tinga', servings: 4, cookedG: null, items: INGREDIENTS },
        {
          id: null,
          foodId: theirs.id,
        },
      ),
    );
    const foods = db.select().from(customFoods).all();
    expect(foods.find((f) => f.id === theirs.id)).toMatchObject({
      userId: B,
      name: 'Their soup',
      kcal: 50,
    });
    // The recipe logs through a food of A's own.
    const [recipe] = db.select().from(recipes).where(eq(recipes.id, id)).all();
    expect(recipe.foodId).not.toBe(theirs.id);
    expect(foods.find((f) => f.id === recipe.foodId)).toMatchObject({ userId: A, name: 'Tinga' });
  });

  it("never touches another lifter's recipe", () => {
    const id = saveRecipe(B, null, {
      name: 'Theirs',
      servings: 1,
      cookedG: null,
      items: INGREDIENTS,
    });
    deleteRecipe(A, id);
    expect(db.select().from(recipes).all()).toHaveLength(1);
  });
});

describe('the food data import and export', () => {
  const fileOf = (text: string) => {
    const result = readFoodFile(text, '2026-12-02');
    if (!result.ok) throw new Error(result.reason);
    return result.file;
  };
  const owned = <T extends { userId: string }>(rows: T[], userId: string) =>
    rows.filter((r) => r.userId === userId);

  it("moves A's recipes, saved meals and stars to B, and a second import adds nothing", () => {
    saveRecipe(A, null, {
      name: 'Tinga',
      servings: 4,
      cookedG: 800,
      items: [
        {
          foodId: null,
          name: 'Chicken',
          grams: 500,
          kcal: 600,
          proteinG: 112,
          carbsG: 0,
          fatG: 13,
          fiberG: 0,
        },
      ],
    });
    const [{ foodId: tinga }] = db.select().from(recipes).all();
    entry({ foodId: tinga, name: 'Tinga', grams: 200, kcal: 150 });
    createSavedMeal(A, 'Usual', [entry({ name: 'Oats' })]);
    setFavorite(A, tinga!, true);
    setFavorite(A, 'oats-raw', true);

    const text = JSON.stringify(buildExport(A, 'food'));
    const first = importFoodFile(B, fileOf(text));
    expect(first).toMatchObject({ recipes: 1, meals: 1, favorites: 2 });

    const [recipe] = owned(db.select().from(recipes).all(), B);
    const foods = owned(db.select().from(customFoods).all(), B);
    // The recipe's food, written from its ingredients: 600 kcal in an 800 g pot.
    expect(foods).toEqual([
      expect.objectContaining({ id: recipe.foodId, kcal: 75, servingG: 200 }),
    ]);
    expect(owned(db.select().from(recipeItems).all(), B)).toHaveLength(1);
    const logged = owned(db.select().from(foodLogs).all(), B).find((e) => e.name === 'Tinga');
    expect(logged?.foodId).toBe(recipe.foodId);
    const stars = owned(db.select().from(foodFavorites).all(), B).map((f) => f.foodId);
    expect(stars.sort()).toEqual([recipe.foodId, 'oats-raw'].sort());
    expect(owned(db.select().from(savedMealItems).all(), B).map((i) => i.name)).toEqual(['Oats']);

    expect(importFoodFile(B, fileOf(text))).toMatchObject({
      added: 0,
      foods: 0,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });
    expect(owned(db.select().from(recipes).all(), B)).toHaveLength(1);
    expect(owned(db.select().from(customFoods).all(), B)).toHaveLength(1);
  });

  it("imports the prompt's example as an own food and a recipe that logs", () => {
    expect(importFoodFile(A, fileOf(FOODS_EXAMPLE))).toMatchObject({ foods: 1, recipes: 1 });
    const foods = db.select().from(customFoods).all();
    expect(foods.map((f) => f.name).sort()).toEqual(['Corn tortillas', 'Turkey tacos']);
    const [recipe] = db.select().from(recipes).all();
    expect(foods.find((f) => f.name === 'Turkey tacos')?.id).toBe(recipe.foodId);
    // The pieces are tied to the file's own food, so the recipe counts them in its servings.
    const tortillas = db.select().from(recipeItems).all()[0];
    expect(tortillas).toMatchObject({
      foodId: foods.find((f) => f.name === 'Corn tortillas')?.id,
      grams: 150,
      unitG: 30,
    });
  });

  describe('the foods and recipes file, edited and brought back', () => {
    type File = {
      foods: Record<string, unknown>[];
      recipes: { ingredients: Record<string, unknown>[]; [key: string]: unknown }[];
    };
    const exported = (userId = A): File => JSON.parse(foodsFileText(userId)) as File;
    const bring = (file: File, userId = A) => importFoodFile(userId, fileOf(JSON.stringify(file)));
    const changes = (file: File, userId = A) => {
      const plan = previewFoodImport(userId, fileOf(JSON.stringify(file)));
      return {
        foods: plan.foods.length,
        recipes: plan.recipes.length,
        foodUpdates: plan.foodUpdates?.map((f) => f.name) ?? [],
        recipeUpdates: plan.recipeUpdates?.map((r) => r.name) ?? [],
      };
    };
    const NONE = { foods: 0, recipes: 0, foodUpdates: [], recipeUpdates: [] };

    beforeEach(() => {
      importFoodFile(A, fileOf(FOODS_EXAMPLE));
    });

    it('changes nothing as it was exported, however odd the amounts', () => {
      saveRecipe(A, null, {
        name: 'Odd pot',
        servings: 3,
        cookedG: 777.7,
        items: [
          { ...lineAt(7.3, 28.35), kcal: 13, proteinG: 0.1, carbsG: 3.3, fatG: 0, fiberG: 0.7 },
          { ...lineAt(1333.3, 1), kcal: 2111, proteinG: 88.8, carbsG: 0.1, fatG: 9.9, fiberG: 0 },
          // Over 1,000 kcal per 100 g: a label typed wrong is still the lifter's to bring back.
          { ...lineAt(10, 1), kcal: 120 },
        ],
      });
      createCustomFood(A, { ...BAR, name: 'Long decimals', kcal: 123.456789 });
      const file = exported();
      expect(fileOf(JSON.stringify(file)).invalidRows).toEqual([]);
      expect(changes(file)).toEqual(NONE);
    });

    it('updates a recipe in place: its id, its food and what was logged stay', () => {
      const [before] = db.select().from(recipes).all();
      const logged = entry({ foodId: before.foodId, name: 'Turkey tacos', grams: 275, kcal: 406 });
      const file = exported();
      // More turkey, one tortilla fewer, no eggs: only the amounts are touched.
      file.recipes[0].ingredients[0].count = 4;
      file.recipes[0].ingredients[1].grams = 400;
      file.recipes[0].ingredients.pop();
      expect(changes(file)).toEqual({ ...NONE, recipeUpdates: ['Turkey tacos'] });
      bring(file);

      const [after, ...more] = db.select().from(recipes).all();
      expect(more).toEqual([]);
      expect([after.id, after.foodId]).toEqual([before.id, before.foodId]);
      const items = db.select().from(recipeItems).all();
      expect(items.map((i) => [i.name, i.grams, i.kcal])).toEqual([
        ['Corn tortillas', 120, 262],
        ['Turkey breast, raw', 400, 456],
      ]);
      // Its food is rewritten from them: half of 718 kcal a serving.
      const food = db.select().from(customFoods).where(eq(customFoods.id, before.foodId!)).all()[0];
      expect(Math.round((food.kcal * food.servingG) / 100)).toBe(359);
      expect(db.select().from(foodLogs).where(eq(foodLogs.id, logged.id)).all()[0].kcal).toBe(406);
      // The same file again is already here.
      expect(changes(file)).toEqual(NONE);
    });

    it("updates by name with no id, so an assistant's own file never doubles a recipe", () => {
      const file = JSON.parse(FOODS_EXAMPLE) as File;
      file.foods[0].kcal_100g = 230;
      file.recipes[0].servings = 3;
      bring(file);
      expect(db.select().from(recipes).all()).toHaveLength(1);
      expect(db.select().from(customFoods).all()).toHaveLength(2);
      expect(changes(file)).toEqual(NONE);
    });

    it('renames by id, and leaves out of a rename whatever the file leaves out', () => {
      const file = exported();
      file.recipes[0].name = 'Tacos de pavo';
      file.foods = [];
      bring(file);
      expect(
        db
          .select()
          .from(recipes)
          .all()
          .map((r) => r.name),
      ).toEqual(['Tacos de pavo']);
      expect(db.select().from(customFoods).all()).toHaveLength(2);
    });

    it("never guesses between two of the same name, nor touches another lifter's", () => {
      const file = exported();
      // B holds nothing: A's ids mean nothing there, so it is all new and A's stays.
      file.recipes[0].servings = 9;
      bring(file, B);
      expect(owned(db.select().from(recipes).all(), A)[0].servings).toBe(2);
      expect(owned(db.select().from(recipes).all(), B)[0].servings).toBe(9);

      createCustomFood(A, { ...BAR, name: 'Bar' });
      createCustomFood(A, { ...BAR, name: 'Bar', kcal: 401 });
      const twins = { foods: [{ name: 'Bar', kcal_100g: 500 }], recipes: [] };
      expect(changes(twins)).toMatchObject({ foods: 1, foodUpdates: [] });
    });

    it("does not edit a recipe's food as if it were a plain one", () => {
      const file = { foods: [{ name: 'Turkey tacos', kcal_100g: 1 }], recipes: [] };
      expect(changes(file)).toMatchObject({ foods: 1, foodUpdates: [] });
      expect(exported().foods.map((f) => f.name)).toEqual(['Corn tortillas']);
    });
  });
});

describe('a recipe eaten differently', () => {
  it('replaces its entry with the ingredients, in the same meal, in one go', () => {
    const first = entry({ meal: 'lunch', foodId: 'r-food', name: 'Tacos', grams: 275, kcal: 400 });
    entry({ meal: 'dinner', foodId: 'r-food', name: 'Tacos', grams: 100, kcal: 145 });
    replaceEntries(A, [first.id], { date: first.date, meal: 'lunch' }, [
      { ...lineAt(60, 30), name: 'Tortillas' },
      { ...lineAt(200, 1), name: 'Turkey' },
    ]);
    const at = (meal: string) =>
      diaryOn(first.date).flatMap((e) => (e.meal === meal ? [[e.name, e.grams]] : []));
    expect(at('lunch')).toEqual([
      ['Tortillas', 60],
      ['Turkey', 200],
    ]);
    expect(at('dinner')).toEqual([['Tacos', 100]]);
    expect(
      db
        .select()
        .from(syncDeletions)
        .all()
        .map((d) => d.rowId),
    ).toEqual([first.id]);
  });

  it("leaves another lifter's entry alone", () => {
    const mine = entry({ name: 'Mine' });
    replaceEntries(B, [mine.id], { date: mine.date, meal: 'lunch' }, []);
    expect(diaryOn(mine.date).map((e) => e.id)).toEqual([mine.id]);
  });
});
