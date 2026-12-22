import { and, asc, desc, eq, gte, inArray, isNotNull, lte } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  customFoods,
  foodBarcodes,
  foodFavorites,
  foodLogs,
  foodSources,
  type FoodLog,
  type Meal,
} from '@/db/schema';
import { recordDeletion } from '@/features/sync/tombstones';
import { randomId } from '@/lib/crypto';

import { clearFasted } from './day-marks.repo';
import { scale, type Totals } from './diary';
import type { Per100 } from './foods';
import { joined, joinTarget, type DiaryEntry } from './food-merge';

export type NewEntry = Totals & {
  date: string;
  meal: Meal;
  /** Catalogue slug or custom-food id; null for a quick-add. */
  foodId: string | null;
  name: string;
  grams: number | null;
  /** The grams one of the amount's unit weighs (`food_logs.unit_g`); left out where nobody
   * said — a meal idea's grams, an older saved meal's food — and then read from the weight. */
  unitG?: number | null;
};

/** What logging did: the row written, and whether it was an entry already there that grew. */
export type Logged = { row: FoodLog; joined: boolean };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Write one entry inside `tx`: when its meal of that day already holds the same food in the same
 * unit (`joins`), that entry GROWS — its amount and snapshot summed, `updatedAt` stamped — and no
 * row is added (owner's report, 2026-12-10: two slices logged one at a time are one row); else a
 * new row. `at` stamps a new row (a copy keeps its source's order). A quick add never joins.
 * EVERY add goes through here, so here is where a fast marked on the day is cleared
 * (`clearFasted`): the day holds food now.
 */
const writeEntry = (tx: Tx, userId: string, entry: NewEntry, at?: Date): Logged => {
  clearFasted(tx, userId, [entry.date]);
  const add = { ...entry, unitG: entry.unitG ?? null };
  if (add.foodId != null && add.grams != null) {
    const held = tx
      .select()
      .from(foodLogs)
      .where(
        and(
          eq(foodLogs.userId, userId),
          eq(foodLogs.date, add.date),
          eq(foodLogs.meal, add.meal),
          eq(foodLogs.foodId, add.foodId),
        ),
      )
      .orderBy(asc(foodLogs.createdAt))
      .all();
    const target = joinTarget(held, add);
    if (target) {
      const [row] = tx
        .update(foodLogs)
        .set({ ...joined(target, add), updatedAt: new Date() })
        .where(eq(foodLogs.id, target.id))
        .returning()
        .all();
      return { row, joined: true };
    }
  }
  const [row] = tx
    .insert(foodLogs)
    .values({ id: randomId(), userId, ...add, ...(at ? { createdAt: at, updatedAt: at } : {}) })
    .returning()
    .all();
  return { row, joined: false };
};

/** Log one entry: a new row, or the same food in the same unit already in that meal grown —
 * and which of the two it was. */
export const logEntry = (userId: string, entry: NewEntry): Logged =>
  db.transaction((tx) => writeEntry(tx, userId, entry));

/** Log one entry (`logEntry`): the row it landed in. */
export const addEntry = (userId: string, entry: NewEntry): FoodLog => logEntry(userId, entry).row;

/**
 * Log an amount of a food — a search row's +, the detail's Add, a scanned package — counted in
 * `unitG` (`amounts.ts`), its totals scaled from the food.
 */
export const logFood = (
  userId: string,
  to: { date: string; meal: Meal },
  food: Per100 & { id: string; name: string },
  grams: number,
  unitG: number,
): Logged =>
  logEntry(userId, {
    ...to,
    foodId: food.id,
    name: food.name,
    grams,
    unitG,
    ...scale(food, grams),
  });

/**
 * Change a logged entry in place (the food detail's entry mode): its meal, or its amount with the
 * totals that amount holds — a new snapshot the caller computes. `updatedAt` moves so sync carries
 * the change.
 */
export const updateEntry = (
  id: string,
  patch: Partial<Pick<NewEntry, 'meal' | 'name' | 'grams' | 'unitG' | keyof Totals>>,
): void => {
  db.update(foodLogs)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(foodLogs.id, id))
    .run();
};

/** The entry the diary shows, as `groupEntries` read it: a row, maybe with others read into it. */
type Shown = Pick<FoodLog, 'id' | 'grams' | 'unitG' | keyof Totals> &
  Partial<Pick<DiaryEntry, 'merged'>>;

/**
 * Save an entry the diary shows: the patch on its row — and when other rows were read into it
 * (`groupEntries`), all of them written back as ONE: this row takes the amount shown and the
 * patch, the others are deleted (tombstoned: `food_logs` syncs), in one transaction.
 */
export const saveEntry = (entry: Shown, patch: Parameters<typeof updateEntry>[1]): void => {
  const merged = entry.merged ?? [];
  if (!merged.length) {
    updateEntry(entry.id, patch);
    return;
  }
  const { grams, unitG, kcal, proteinG, carbsG, fatG, fiberG } = entry;
  db.transaction((tx) => {
    tx.update(foodLogs)
      .set({ grams, unitG, kcal, proteinG, carbsG, fatG, fiberG, ...patch, updatedAt: new Date() })
      .where(eq(foodLogs.id, entry.id))
      .run();
    for (const id of merged) tx.delete(foodLogs).where(eq(foodLogs.id, id)).run();
  });
  for (const id of merged) recordDeletion('food_logs', id);
};

/** Remove an entry the diary shows, with every row read into it. */
export const removeEntry = (
  entry: Pick<DiaryEntry, 'id'> & Partial<Pick<DiaryEntry, 'merged'>>,
) => {
  const ids = [entry.id, ...(entry.merged ?? [])];
  db.transaction((tx) => {
    for (const id of ids) tx.delete(foodLogs).where(eq(foodLogs.id, id)).run();
  });
  for (const id of ids) recordDeletion('food_logs', id);
};

/**
 * A logged dish written back as what was really eaten (a recipe with more turkey and no potatoes):
 * its rows go and its foods take their place in the meal, each its own entry to change later, in
 * one transaction. The new rows keep the dish's moment, so the meal reads in the same order.
 */
export const replaceEntries = (
  userId: string,
  ids: readonly string[],
  to: { date: string; meal: Meal },
  items: readonly Omit<NewEntry, 'date' | 'meal'>[],
): void => {
  const gone = db.transaction((tx) => {
    const rows = tx
      .delete(foodLogs)
      .where(and(eq(foodLogs.userId, userId), inArray(foodLogs.id, [...ids])))
      .returning()
      .all();
    if (!rows.length) return [];
    const at = Math.min(...rows.map((r) => r.createdAt.getTime()));
    items.forEach((item, i) => writeEntry(tx, userId, { ...item, ...to }, new Date(at + i)));
    return rows.map((r) => r.id);
  });
  for (const id of gone) recordDeletion('food_logs', id);
};

/** Live query: one day's entries in the order they were logged. */
export const dayEntriesQuery = (userId: string, date: string) =>
  db
    .select()
    .from(foodLogs)
    .where(and(eq(foodLogs.userId, userId), eq(foodLogs.date, date)))
    .orderBy(asc(foodLogs.createdAt));

/** Live query: the entries of a span of days ('YYYY-MM-DD', both ends in), for the reports. */
export const entriesBetweenQuery = (userId: string, from: string, to: string) =>
  db
    .select({
      date: foodLogs.date,
      meal: foodLogs.meal,
      kcal: foodLogs.kcal,
      proteinG: foodLogs.proteinG,
      carbsG: foodLogs.carbsG,
      fatG: foodLogs.fatG,
      fiberG: foodLogs.fiberG,
    })
    .from(foodLogs)
    .where(and(eq(foodLogs.userId, userId), gte(foodLogs.date, from), lte(foodLogs.date, to)));

/**
 * Live query: the newest entries that link a food, enough of them for `limit` foods once each
 * (`recentFoods` reduces them) — so History shows what a row's + logged a moment ago.
 */
export const recentEntriesQuery = (userId: string, limit: number) =>
  db
    .select({ foodId: foodLogs.foodId, grams: foodLogs.grams, unitG: foodLogs.unitG })
    .from(foodLogs)
    .where(and(eq(foodLogs.userId, userId), isNotNull(foodLogs.foodId)))
    .orderBy(desc(foodLogs.createdAt))
    .limit(limit * 6);

export type CustomFoodInput = {
  name: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  servingG: number;
};

export const customFoodsQuery = (userId: string) =>
  db
    .select()
    .from(customFoods)
    .where(eq(customFoods.userId, userId))
    .orderBy(asc(customFoods.name));

/** Live query: one of the lifter's own foods, as at most one row (the edit form's load). */
export const customFoodQuery = (userId: string, id: string) =>
  db
    .select()
    .from(customFoods)
    .where(and(eq(customFoods.userId, userId), eq(customFoods.id, id)))
    .limit(1);

export const createCustomFood = (userId: string, input: CustomFoodInput) => {
  const [row] = db
    .insert(customFoods)
    .values({ id: randomId(), userId, ...input })
    .returning()
    .all();
  return row;
};

/** A corrected label. Entries already logged keep their snapshot: what was eaten stays eaten. */
export const updateCustomFood = (id: string, input: CustomFoodInput): void => {
  db.update(customFoods)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(customFoods.id, id))
    .run();
};

/** Logged entries keep their own snapshot, so deleting a food never touches history. Its
 * barcodes and its star go with it (both local only: no tombstone). */
export const deleteCustomFood = (id: string): void => {
  db.transaction((tx) => {
    tx.delete(customFoods).where(eq(customFoods.id, id)).run();
    tx.delete(foodBarcodes).where(eq(foodBarcodes.customFoodId, id)).run();
    tx.delete(foodSources).where(eq(foodSources.customFoodId, id)).run();
    tx.delete(foodFavorites).where(eq(foodFavorites.foodId, id)).run();
  });
  recordDeletion('custom_foods', id);
};

type MealEntries = { date: string; meal: Meal; items: Omit<NewEntry, 'date' | 'meal'>[] };

/**
 * Log a meal idea as its INGREDIENT rows, not as one lump: the lifter can then
 * drop the avocado they skipped or change the rice without losing the rest.
 * `scaled` lets a plan or a portion tweak scale every ingredient at once. A food the meal
 * already holds in the same unit grows instead (`writeEntry`).
 */
export const addMealEntries = (userId: string, meal: MealEntries): void =>
  addMealsEntries(userId, [meal]);

/** Several meals' ingredient rows (a day plan's) in ONE transaction: all of them land, or none.
 * A fast marked on a day that gains food is cleared (`writeEntry`). */
export const addMealsEntries = (userId: string, meals: readonly MealEntries[]): void => {
  db.transaction((tx) => {
    for (const { date, meal, items } of meals) {
      for (const item of items) writeEntry(tx, userId, { ...item, date, meal });
    }
  });
};

/** One entry of a copy: written like any, so a food the day's meal already holds grows. */
export const copyEntry = (tx: Tx, userId: string, entry: NewEntry, at: Date): Logged =>
  writeEntry(tx, userId, entry, at);
