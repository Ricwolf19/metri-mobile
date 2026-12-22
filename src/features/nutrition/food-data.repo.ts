import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  customFoods,
  dayMarks,
  foodBarcodes,
  foodFavorites,
  foodLogs,
  recipeItems,
  recipes,
  savedMealItems,
  savedMeals,
  waterLogs,
} from '@/db/schema';
import { dayStartMs } from '@/lib/date';
import { randomId } from '@/lib/crypto';

import { clearFasted } from './day-marks.repo';
import { MEALS } from './diary';
import type { DiaryRow, WaterRow } from './food-csv';
import {
  dateSpan,
  entryKey,
  markKey,
  mealKey,
  planFoodImport,
  recipeKey,
  waterKey,
  type FoodFile,
  type FoodImportPlan,
  type HeldShortcuts,
} from './food-import';
import { foodsFile } from './foods-export';
import { writeRecipe } from './recipes.repo';
import { insertSavedMeal } from './saved-meals.repo';

type Reader = Pick<typeof db, 'select' | 'selectDistinct'>;

/** The plan against what `userId` holds now: the diary and the water over the file's days, and
 * their own foods. */
const planAgainst = (
  q: Reader,
  userId: string,
  file: FoodFile,
  newId: () => string,
): FoodImportPlan => {
  const span = dateSpan(file.entries);
  const waterSpan = dateSpan(file.water);
  const drunk = waterSpan
    ? q
        .select({ date: waterLogs.date, ml: waterLogs.ml })
        .from(waterLogs)
        .where(
          and(
            eq(waterLogs.userId, userId),
            gte(waterLogs.date, waterSpan.from),
            lte(waterLogs.date, waterSpan.to),
          ),
        )
        .all()
        .map(waterKey)
    : [];
  const logged = span
    ? q
        .select({
          date: foodLogs.date,
          meal: foodLogs.meal,
          name: foodLogs.name,
          grams: foodLogs.grams,
          kcal: foodLogs.kcal,
        })
        .from(foodLogs)
        .where(
          and(
            eq(foodLogs.userId, userId),
            gte(foodLogs.date, span.from),
            lte(foodLogs.date, span.to),
          ),
        )
        .all()
        .map(entryKey)
    : [];
  const own =
    file.foods.length || file.upsert
      ? q.select().from(customFoods).where(eq(customFoods.userId, userId)).all()
      : [];
  return planFoodImport(file, logged, own, newId, drunk, heldShortcuts(q, userId, file));
};

/** The recipes, saved meals, stars and day marks `userId` holds, read only when the file brings
 * some (and, for the file's marks, which of their days already hold food). */
const heldShortcuts = (q: Reader, userId: string, file: FoodFile): HeldShortcuts => {
  const groups = <T extends { id: string }, I>(
    parents: T[],
    items: I[],
    parentOf: (item: I) => string,
  ) =>
    parents.map((parent) => ({
      parent,
      items: items.filter((item) => parentOf(item) === parent.id),
    }));
  const held: HeldShortcuts = { recipes: [], meals: [], favorites: [] };
  // The foods file reads them for its foods too: a recipe's food is never edited as a plain one.
  if (file.recipes.length || file.upsert) {
    const rows = q.select().from(recipes).where(eq(recipes.userId, userId)).all();
    const items = q
      .select()
      .from(recipeItems)
      .where(eq(recipeItems.userId, userId))
      .orderBy(asc(recipeItems.orderIndex))
      .all();
    held.recipes = groups(rows, items, (i) => i.recipeId).map(({ parent, items: lines }) => ({
      key: recipeKey({ ...parent, items: lines }),
      foodId: parent.foodId,
      id: parent.id,
      recipe: { ...parent, items: lines },
    }));
  }
  if (file.meals.length) {
    const rows = q.select().from(savedMeals).where(eq(savedMeals.userId, userId)).all();
    const items = q
      .select()
      .from(savedMealItems)
      .where(eq(savedMealItems.userId, userId))
      .orderBy(asc(savedMealItems.orderIndex))
      .all();
    held.meals = groups(rows, items, (i) => i.savedMealId).map(({ parent, items: lines }) =>
      mealKey({ ...parent, items: lines }),
    );
  }
  if (file.favorites.length) {
    held.favorites = q
      .select({ foodId: foodFavorites.foodId })
      .from(foodFavorites)
      .where(eq(foodFavorites.userId, userId))
      .all()
      .map((f) => f.foodId);
  }
  const days = [...new Set((file.marks ?? []).map((m) => m.date))];
  if (days.length) {
    held.marks = q
      .select({ date: dayMarks.date, kind: dayMarks.kind })
      .from(dayMarks)
      .where(and(eq(dayMarks.userId, userId), inArray(dayMarks.date, days)))
      .all()
      .map(markKey);
    held.foodDays = q
      .selectDistinct({ date: foodLogs.date })
      .from(foodLogs)
      .where(and(eq(foodLogs.userId, userId), inArray(foodLogs.date, days)))
      .all()
      .map((d) => d.date);
  }
  return held;
};

/** What importing `file` would do right now — the confirm's numbers — without writing. */
export const previewFoodImport = (userId: string, file: FoodFile): FoodImportPlan =>
  planAgainst(db, userId, file, randomId);

/**
 * Write `file` into `userId`'s diary in ONE transaction, planned again inside it so what
 * lands matches what the diary holds at that moment. Every id is fresh, ownership is the
 * importer's and `updatedAt` is now, so sync pushes each row. An entry's `createdAt` is its
 * own day, in file order: it is history, and the day view and "Recent" both order by it.
 */
export const importFoodFile = (
  userId: string,
  file: FoodFile,
): {
  added: number;
  skipped: number;
  foods: number;
  water: number;
  recipes: number;
  meals: number;
  favorites: number;
  marks: number;
} =>
  db.transaction((tx) => {
    const plan = planAgainst(tx, userId, file, randomId);
    const now = new Date();
    for (const food of plan.foods) {
      tx.insert(customFoods)
        .values({ ...food, userId, createdAt: now, updatedAt: now })
        .run();
    }
    for (const { id, ...food } of plan.foodUpdates ?? []) {
      tx.update(customFoods)
        .set({ ...food, updatedAt: now })
        .where(and(eq(customFoods.userId, userId), eq(customFoods.id, id)))
        .run();
    }
    // A code the lifter already finds a food by keeps that food: one per (user, code).
    for (const c of plan.codes ?? []) {
      tx.insert(foodBarcodes)
        .values({
          id: randomId(),
          userId,
          code: c.code,
          customFoodId: c.foodId,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .run();
    }
    plan.entries.forEach((e, i) => {
      tx.insert(foodLogs)
        .values({
          id: randomId(),
          userId,
          date: e.date,
          meal: e.meal,
          foodId: e.foodId,
          name: e.name,
          grams: e.grams,
          unitG: e.unitG ?? null,
          kcal: e.kcal,
          proteinG: e.proteinG,
          carbsG: e.carbsG,
          fatG: e.fatG,
          fiberG: e.fiberG,
          createdAt: new Date(dayStartMs(e.date) + i),
          updatedAt: now,
        })
        .run();
    });
    // A day the file fills with food is no fast.
    clearFasted(
      tx,
      userId,
      plan.entries.map((e) => e.date),
    );
    plan.water.forEach((w, i) => {
      tx.insert(waterLogs)
        .values({
          id: randomId(),
          userId,
          date: w.date,
          ml: w.ml,
          createdAt: new Date(dayStartMs(w.date) + i),
          updatedAt: now,
        })
        .run();
    });
    // A recipe writes its own food from its ingredients, under the id the plan gave it, so the
    // entries and stars that link to it land on it.
    for (const recipe of plan.recipes) {
      writeRecipe(tx, userId, recipe, { id: null, foodId: recipe.foodId }, now);
    }
    for (const recipe of plan.recipeUpdates ?? []) {
      writeRecipe(tx, userId, recipe, { id: recipe.id, foodId: recipe.foodId }, now);
    }
    for (const meal of plan.meals) insertSavedMeal(tx, userId, meal.name, meal.items, now);
    for (const foodId of plan.favorites) {
      tx.insert(foodFavorites)
        .values({ id: randomId(), userId, foodId, createdAt: now, updatedAt: now })
        .onConflictDoNothing()
        .run();
    }
    // One per (user, day, kind): a day the device already marked keeps its own mark.
    for (const m of plan.marks ?? []) {
      tx.insert(dayMarks)
        .values({
          id: randomId(),
          userId,
          date: m.date,
          kind: m.kind,
          status: m.status,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .run();
    }
    return {
      added: plan.entries.length,
      skipped: plan.skipped + plan.waterSkipped,
      foods: plan.foods.length,
      water: plan.water.length,
      recipes: plan.recipes.length,
      meals: plan.meals.length,
      favorites: plan.favorites.length,
      marks: plan.marks?.length ?? 0,
    };
  });

const MEAL_ORDER = new Map(MEALS.map((meal, i) => [meal, i]));

/** Every diary entry for the CSV: by day, then meal, then the order it was logged. */
export const diaryRows = (userId: string): DiaryRow[] =>
  db
    .select({
      date: foodLogs.date,
      meal: foodLogs.meal,
      name: foodLogs.name,
      grams: foodLogs.grams,
      kcal: foodLogs.kcal,
      proteinG: foodLogs.proteinG,
      carbsG: foodLogs.carbsG,
      fatG: foodLogs.fatG,
      fiberG: foodLogs.fiberG,
    })
    .from(foodLogs)
    .where(eq(foodLogs.userId, userId))
    .orderBy(asc(foodLogs.date), asc(foodLogs.createdAt))
    .all()
    // A stable sort: within a meal the logging order from the query stays.
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (MEAL_ORDER.get(a.meal) ?? 0) - (MEAL_ORDER.get(b.meal) ?? 0),
    );

/** Every drink for the CSV, by day, then the order it was logged. */
export const waterRows = (userId: string): WaterRow[] =>
  db
    .select({ date: waterLogs.date, ml: waterLogs.ml })
    .from(waterLogs)
    .where(eq(waterLogs.userId, userId))
    .orderBy(asc(waterLogs.date), asc(waterLogs.createdAt))
    .all();

/** The lifter's own foods and recipes as the file that edits them all at once (`foods-export.ts`).
 * A recipe's food is the recipe's, so it is no food of the list. */
export const foodsFileText = (userId: string): string => {
  const rows = db
    .select()
    .from(recipes)
    .where(eq(recipes.userId, userId))
    .orderBy(asc(recipes.name))
    .all();
  const items = db
    .select()
    .from(recipeItems)
    .where(eq(recipeItems.userId, userId))
    .orderBy(asc(recipeItems.orderIndex))
    .all();
  const recipeFoods = new Set(rows.map((r) => r.foodId));
  const foods = db
    .select()
    .from(customFoods)
    .where(eq(customFoods.userId, userId))
    .orderBy(asc(customFoods.name))
    .all()
    .filter((f) => !recipeFoods.has(f.id));
  return foodsFile(
    foods,
    rows.map((r) => ({ ...r, items: items.filter((i) => i.recipeId === r.id) })),
  );
};
