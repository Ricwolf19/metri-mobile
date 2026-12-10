import { useMemo } from 'react';

import { useLiveQuery } from '@/db/useLiveQuery';

import type { FoodUnits } from './amounts';
import { catalogFood } from './catalog';
import { customFoodsQuery } from './food-log.repo';
import { packagedFoodById } from './packaged';

/**
 * What each food of an editor's lines is counted in (`amounts.ts`): a catalogue food's serving
 * and household portions, the lifter's own food's serving (read live), a package's serving —
 * null for a food no longer known, which counts in grams. For the screens that EDIT amounts (a
 * recipe, a saved meal): a catalogue food beyond the staples loads the catalogue, as their food
 * search does anyway.
 */
export const useFoodUnits = (userId: string): ((foodId: string | null) => FoodUnits | null) => {
  // Deps: the user resolves after mount (`useLiveQuery`'s rule).
  const { data: own } = useLiveQuery(customFoodsQuery(userId), [userId]);
  return useMemo(() => {
    const mine = new Map(own.map((f) => [f.id, f]));
    return (foodId: string | null): FoodUnits | null => {
      if (!foodId) return null;
      const food = catalogFood(foodId) ?? mine.get(foodId) ?? packagedFoodById(foodId);
      return food
        ? { servingG: food.servingG, portions: 'portions' in food ? food.portions : [] }
        : null;
    };
  }, [own]);
};
