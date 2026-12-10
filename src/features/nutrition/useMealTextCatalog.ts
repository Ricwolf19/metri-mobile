import { useMemo } from 'react';

import { useLiveQuery } from '@/db/useLiveQuery';
import { useI18n } from '@/i18n';

import { searchableFoods } from './catalog';
import { customFoodsQuery } from './food-log.repo';
import { fromCustom, searchFoods, type Food } from './foods';
import { portionsOfFood, type MealTextCatalog } from './meal-text';

/**
 * What a described meal is read against: the lifter's own foods and the catalogue, searched as
 * the add sheet searches them (`searchFoods`), behind answers kept per query — a keystroke
 * re-reads the whole text, and only the words that changed are looked up again.
 *
 * A catalogue food's household portions reach the parser through `portions` (`portionsOfFood`:
 * "1 cup" a cup, "2 slices" two of a slice), so "una taza de arroz" is a cup; a food with none,
 * or a count with no measure said, falls back to its serving.
 */
export const useMealTextCatalog = (userId: string): MealTextCatalog => {
  const { locale } = useI18n();
  const { data: custom } = useLiveQuery(customFoodsQuery(userId), [userId]);
  return useMemo(() => {
    // The add sheet's own list while the own foods are the same: one search index for both.
    const foods = searchableFoods(custom.map(fromCustom), locale);
    const answers = new Map<string, readonly Food[]>();
    return {
      locale,
      search: (query) => {
        let hits = answers.get(query);
        if (!hits) {
          hits = searchFoods(foods, query);
          answers.set(query, hits);
        }
        return hits;
      },
      portions: portionsOfFood,
    };
  }, [custom, locale]);
};
