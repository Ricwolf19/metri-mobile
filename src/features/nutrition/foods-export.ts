import type { CustomFood, Recipe, RecipeItem } from '@/db/schema';

import { GRAM_UNIT, sameWeight } from './amounts';
import { FOODS_FILE_VERSION } from './food-import';

/**
 * The lifter's own foods and recipes as one file to edit — by hand or by an assistant — and bring
 * back: `food-import.ts` finds each by its `id` and updates it, so the same file twice changes
 * nothing. Built to be edited: every value is per 100 g and every amount is said ONCE (grams, or a
 * count and what one weighs), so changing an amount never leaves totals behind that no longer
 * match it.
 */

type Values = Pick<CustomFood, 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG'>;

/** Four decimals: enough for the totals to come back as they were stored, at any real weight. */
const exact = (n: number): number => Math.round(n * 10_000) / 10_000;

const per100 = (v: Values) => ({
  kcal_100g: v.kcal,
  protein_100g: v.proteinG,
  carbs_100g: v.carbsG,
  fat_100g: v.fatG,
  fiber_100g: v.fiberG,
});

/** What 100 g of an ingredient holds, from the totals of its amount. */
const basis = (item: RecipeItem): Values => {
  const k = item.grams > 0 ? 100 / item.grams : 0;
  return {
    kcal: exact(item.kcal * k),
    proteinG: exact(item.proteinG * k),
    carbsG: exact(item.carbsG * k),
    fatG: exact(item.fatG * k),
    fiberG: exact(item.fiberG * k),
  };
};

const ingredient = (item: RecipeItem) => ({
  food: item.name,
  ...(item.foodId ? { food_id: item.foodId } : null),
  ...(item.unitG == null || sameWeight(item.unitG, GRAM_UNIT)
    ? { grams: item.grams }
    : { count: exact(item.grams / item.unitG), unit_g: item.unitG }),
  ...per100(basis(item)),
});

export const foodsFile = (
  foods: readonly CustomFood[],
  recipes: readonly (Recipe & { items: readonly RecipeItem[] })[],
): string =>
  JSON.stringify(
    {
      metri: 'foods',
      version: FOODS_FILE_VERSION,
      foods: foods.map((f) => ({ id: f.id, name: f.name, serving_g: f.servingG, ...per100(f) })),
      recipes: recipes.map((r) => ({
        id: r.id,
        name: r.name,
        servings: r.servings,
        ...(r.cookedG == null ? null : { cooked_g: r.cookedG }),
        ingredients: r.items.map(ingredient),
      })),
    },
    null,
    2,
  );
