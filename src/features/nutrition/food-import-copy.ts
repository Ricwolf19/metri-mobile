import type { ReviewFact, ReviewPlan } from '@/features/plan/import-review';

import { dateSpan, planWrites, type FoodFile, type FoodImportPlan } from './food-import';

/**
 * The food import's review (the one every import shows, `plan/import-review.ts`): what lands —
 * the lifter's own foods and recipes, new or changed, saved meals and stars by name, the diary's entries with their
 * days, the water with its total, the days marked unknown or fasted (v12) — what is already here
 * and stays (entries and drinks already logged, foods, recipes and meals the lifter already has,
 * stars already given, a day the device already marked, a fast on a day that holds food), and the
 * rows that cannot be read. `foodName` names a star on a food the file does not carry (a
 * catalogue food, a package); one on a food the lifter already had is counted, not named. Pure:
 * no render to test it.
 */
export const foodReviewPlan = (
  plan: FoodImportPlan,
  file: FoodFile,
  foodName: (id: string) => string | null,
): ReviewPlan => {
  // A recipe's food is the recipe's (written from its ingredients), never a plain food.
  const recipeFoods = new Set(file.recipes.flatMap((r) => r.foodId ?? []));
  const marks = plan.marks ?? [];
  const foodUpdates = plan.foodUpdates ?? [];
  const recipeUpdates = plan.recipeUpdates ?? [];
  const names = new Map<string, string>([
    ...plan.foods.map((f): [string, string] => [f.id, f.name]),
    ...plan.recipes.map((r): [string, string] => [r.foodId, r.name]),
  ]);
  const lands: ReviewFact[] = [
    { kind: 'foods', n: plan.foods.length, names: plan.foods.map((f) => f.name) },
    { kind: 'foodUpdates', n: foodUpdates.length, names: foodUpdates.map((f) => f.name) },
    { kind: 'recipes', n: plan.recipes.length, names: plan.recipes.map((r) => r.name) },
    { kind: 'recipeUpdates', n: recipeUpdates.length, names: recipeUpdates.map((r) => r.name) },
    { kind: 'meals', n: plan.meals.length, names: plan.meals.map((m) => m.name) },
    {
      kind: 'favorites',
      n: plan.favorites.length,
      names: plan.favorites.flatMap((id) => names.get(id) ?? foodName(id) ?? []),
    },
    { kind: 'codes', n: plan.codes?.length ?? 0 },
    {
      kind: 'diary',
      n: plan.entries.length,
      days: new Set(plan.entries.map((e) => e.date)).size,
      span: dateSpan(plan.entries),
    },
    {
      kind: 'water',
      n: plan.water.length,
      days: new Set(plan.water.map((w) => w.date)).size,
      ml: plan.water.reduce((sum, w) => sum + w.ml, 0),
    },
    { kind: 'marks', n: marks.length, span: dateSpan(marks) },
  ];
  const kept: ReviewPlan['skipped'] = [
    { kind: 'diary', n: plan.skipped },
    { kind: 'water', n: plan.waterSkipped },
    {
      kind: 'foods',
      n:
        file.foods.filter((f) => !recipeFoods.has(f.id)).length -
        plan.foods.length -
        foodUpdates.length,
    },
    { kind: 'recipes', n: file.recipes.length - plan.recipes.length - recipeUpdates.length },
    { kind: 'meals', n: file.meals.length - plan.meals.length },
    { kind: 'favorites', n: file.favorites.length - plan.favorites.length },
    { kind: 'marks', n: (file.marks?.length ?? 0) - marks.length },
  ];
  const facts = lands.filter((fact) => fact.n > 0);
  return {
    sections: facts.length ? [{ module: 'food', facts }] : [],
    skipped: kept.filter((s) => s.n > 0),
    notes: [],
    refused: file.invalidRows,
    writes: planWrites(plan),
  };
};
