import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { savedMealItems, savedMeals, type SavedMealItem } from '@/db/schema';
import { randomId } from '@/lib/crypto';

import type { NewEntry } from './food-log.repo';

/**
 * Saved meals ("My usual breakfast"): a meal from the diary kept under a name and logged again in
 * one tap, each food at its amount. LOCAL ONLY for now: neither table is synced, so a delete
 * records no tombstone (`features/sync/AGENTS.md`).
 */

/** One food of a saved meal (or of anything logged as several entries): a diary entry without
 * its day and meal. */
export type FoodLine = Omit<NewEntry, 'date' | 'meal'>;

/** Most foods a saved meal keeps. */
export const MAX_MEAL_ITEMS = 60;

/** An item row back as the line it was saved from. */
export const lineOf = (item: SavedMealItem): FoodLine => ({
  foodId: item.foodId,
  name: item.name,
  grams: item.grams,
  unitG: item.unitG,
  kcal: item.kcal,
  proteinG: item.proteinG,
  carbsG: item.carbsG,
  fatG: item.fatG,
  fiberG: item.fiberG,
});

/** Live query: the lifter's saved meals, A to Z. */
export const savedMealsQuery = (userId: string) =>
  db.select().from(savedMeals).where(eq(savedMeals.userId, userId)).orderBy(asc(savedMeals.name));

/** Live query: one saved meal, as at most one row. */
export const savedMealQuery = (userId: string, id: string) =>
  db
    .select()
    .from(savedMeals)
    .where(and(eq(savedMeals.userId, userId), eq(savedMeals.id, id)))
    .limit(1);

/** Live query: every item of every saved meal of the lifter, in each meal's order. */
export const savedMealItemsQuery = (userId: string) =>
  db
    .select()
    .from(savedMealItems)
    .where(eq(savedMealItems.userId, userId))
    .orderBy(asc(savedMealItems.savedMealId), asc(savedMealItems.orderIndex));

type Writer = Pick<typeof db, 'insert'>;

const insertItems = (
  tx: Writer,
  userId: string,
  savedMealId: string,
  items: readonly FoodLine[],
  now: Date,
) => {
  items.slice(0, MAX_MEAL_ITEMS).forEach((item, i) => {
    tx.insert(savedMealItems)
      .values({
        id: randomId(),
        userId,
        savedMealId,
        foodId: item.foodId,
        name: item.name,
        grams: item.grams,
        unitG: item.unitG ?? null,
        kcal: item.kcal,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        fiberG: item.fiberG,
        orderIndex: i,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });
};

/** A new saved meal and its foods inside `tx` (the import writes through here too). */
export const insertSavedMeal = (
  tx: Writer,
  userId: string,
  name: string,
  items: readonly FoodLine[],
  now = new Date(),
): string => {
  const id = randomId();
  tx.insert(savedMeals).values({ id, userId, name, createdAt: now, updatedAt: now }).run();
  insertItems(tx, userId, id, items, now);
  return id;
};

/** Save a meal under `name` with its foods as they were logged. Returns its id. */
export const createSavedMeal = (userId: string, name: string, items: readonly FoodLine[]): string =>
  db.transaction((tx) => insertSavedMeal(tx, userId, name, items));

type Reader = Pick<typeof db, 'select'>;

/** Whether `id` is one of the lifter's saved meals: an id that is not theirs is never written. */
const owns = (tx: Reader, userId: string, id: string): boolean =>
  tx
    .select({ id: savedMeals.id })
    .from(savedMeals)
    .where(and(eq(savedMeals.userId, userId), eq(savedMeals.id, id)))
    .all().length > 0;

/** The saved meal's new name and foods, replacing what it held, in one transaction. Only the
 * lifter's own: another's id changes nothing. */
export const updateSavedMeal = (
  userId: string,
  id: string,
  name: string,
  items: readonly FoodLine[],
): void => {
  const now = new Date();
  db.transaction((tx) => {
    if (!owns(tx, userId, id)) return;
    tx.update(savedMeals)
      .set({ name, updatedAt: now })
      .where(and(eq(savedMeals.userId, userId), eq(savedMeals.id, id)))
      .run();
    tx.delete(savedMealItems)
      .where(and(eq(savedMealItems.userId, userId), eq(savedMealItems.savedMealId, id)))
      .run();
    insertItems(tx, userId, id, items, now);
  });
};

/** The saved meal and its foods, the lifter's own only. What was logged from it stays: each
 * entry is its own row. */
export const deleteSavedMeal = (userId: string, id: string): void => {
  db.transaction((tx) => {
    if (!owns(tx, userId, id)) return;
    tx.delete(savedMealItems)
      .where(and(eq(savedMealItems.userId, userId), eq(savedMealItems.savedMealId, id)))
      .run();
    tx.delete(savedMeals)
      .where(and(eq(savedMeals.userId, userId), eq(savedMeals.id, id)))
      .run();
  });
};
