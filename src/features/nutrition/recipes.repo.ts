import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { customFoods, foodFavorites, recipeItems, recipes, type RecipeItem } from '@/db/schema';
import { recordDeletion } from '@/features/sync/tombstones';
import { randomId } from '@/lib/crypto';

import { RECIPE_LIMIT, recipeFood } from './recipe';
import type { FoodLine } from './saved-meals.repo';

/**
 * Recipes: ingredients and a servings count, LOGGED through one of the lifter's own foods that
 * every save rewrites from the ingredients (`recipe.ts`) — so the search, History, favourites and
 * the food detail's servings work on a recipe unchanged. `recipes` and `recipe_items` are LOCAL
 * ONLY for now (not synced: no tombstone on their deletes); the food behind a recipe is an
 * ordinary `custom_foods` row, synced like any, so deleting it records one.
 */

/** An ingredient: a weighed food line. */
export type RecipeInput = {
  name: string;
  servings: number;
  cookedG: number | null;
  items: readonly (FoodLine & { grams: number })[];
};

/** An item row back as its line. */
export const ingredientOf = (item: RecipeItem): FoodLine & { grams: number } => ({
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

/** Live query: the lifter's recipes, A to Z. */
export const recipesQuery = (userId: string) =>
  db.select().from(recipes).where(eq(recipes.userId, userId)).orderBy(asc(recipes.name));

/** Live query: one recipe, as at most one row. */
export const recipeQuery = (userId: string, id: string) =>
  db
    .select()
    .from(recipes)
    .where(and(eq(recipes.userId, userId), eq(recipes.id, id)))
    .limit(1);

/** Live query: the recipe an own food is logged for, as at most one row (the food detail's
 * "Edit the recipe"). */
export const recipeForFoodQuery = (userId: string, foodId: string) =>
  db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.userId, userId), eq(recipes.foodId, foodId)))
    .limit(1);

/** Live query: one recipe's ingredients, in their order. */
export const recipeItemsQuery = (userId: string, recipeId: string) =>
  db
    .select()
    .from(recipeItems)
    .where(and(eq(recipeItems.userId, userId), eq(recipeItems.recipeId, recipeId)))
    .orderBy(asc(recipeItems.orderIndex));

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Write a recipe inside `tx`: the recipe row (`at.id`, null for a new one), its ingredients
 * (replaced whole) and the own food it logs as (`at.foodId`) — rewritten from the ingredients,
 * or made under that id when it is not there (gone, or an import's new one). Entries already
 * logged keep their snapshot. Returns the recipe's id.
 */
export const writeRecipe = (
  tx: Tx,
  userId: string,
  input: RecipeInput,
  at: { id: string | null; foodId: string | null },
  now = new Date(),
): string => {
  const servings = Math.min(RECIPE_LIMIT.servings, Math.max(1, Math.round(input.servings)));
  const items = input.items.slice(0, RECIPE_LIMIT.items);
  const label = recipeFood({ name: input.name, servings, cookedG: input.cookedG }, items);
  const id = at.id ?? randomId();

  let foodId = at.foodId;
  const [food] = foodId
    ? tx
        .select({ userId: customFoods.userId })
        .from(customFoods)
        .where(eq(customFoods.id, foodId))
        .all()
    : [];
  // Another lifter's food under that id is never rewritten: the recipe gets a food of its own.
  if (food && food.userId !== userId) foodId = null;
  if (label && foodId && food) {
    tx.update(customFoods)
      .set({ ...label, updatedAt: now })
      .where(and(eq(customFoods.userId, userId), eq(customFoods.id, foodId)))
      .run();
  } else if (label) {
    foodId ??= randomId();
    tx.insert(customFoods)
      .values({ id: foodId, userId, ...label, createdAt: now, updatedAt: now })
      .run();
  }

  const row = { name: input.name, servings, cookedG: input.cookedG, foodId, updatedAt: now };
  if (at.id)
    tx.update(recipes)
      .set(row)
      .where(and(eq(recipes.userId, userId), eq(recipes.id, id)))
      .run();
  else
    tx.insert(recipes)
      .values({ id, userId, ...row, createdAt: now })
      .run();

  tx.delete(recipeItems).where(eq(recipeItems.recipeId, id)).run();
  items.forEach((item, i) => {
    tx.insert(recipeItems)
      .values({
        id: randomId(),
        userId,
        recipeId: id,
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
  return id;
};

/** Create (`id` null) or rewrite a recipe, its ingredients and its food, in one transaction. */
export const saveRecipe = (userId: string, id: string | null, input: RecipeInput): string =>
  db.transaction((tx) => {
    const [existing] = id
      ? tx
          .select({ id: recipes.id, foodId: recipes.foodId })
          .from(recipes)
          .where(and(eq(recipes.userId, userId), eq(recipes.id, id)))
          .all()
      : [];
    return writeRecipe(tx, userId, input, existing ?? { id: null, foodId: null });
  });

/**
 * The recipe, its ingredients, the food it was logged through and that food's star. What was
 * logged from it stays: each entry keeps its own snapshot.
 */
export const deleteRecipe = (userId: string, id: string): void => {
  let foodId: string | null = null;
  db.transaction((tx) => {
    const [row] = tx
      .select({ foodId: recipes.foodId })
      .from(recipes)
      .where(and(eq(recipes.userId, userId), eq(recipes.id, id)))
      .all();
    // Only the lifter's own: an id that is not theirs deletes nothing.
    if (!row) return;
    foodId = row.foodId;
    tx.delete(recipeItems).where(eq(recipeItems.recipeId, id)).run();
    tx.delete(recipes).where(eq(recipes.id, id)).run();
    if (foodId) {
      tx.delete(customFoods).where(eq(customFoods.id, foodId)).run();
      tx.delete(foodFavorites)
        .where(and(eq(foodFavorites.userId, userId), eq(foodFavorites.foodId, foodId)))
        .run();
    }
  });
  // `custom_foods` is synced: its delete is recorded right after it (the root's rule).
  if (foodId) recordDeletion('custom_foods', foodId);
};
