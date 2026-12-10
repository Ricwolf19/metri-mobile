import type { LocaleCode } from '@/lib/storage';

import { catalogFood } from './catalog';
import { packagedFoodName, packagedRowById } from './packaged';

/**
 * A food named by its id alone, as a star in an import file carries it: a catalogue food in
 * `locale`, a packaged product (`off:<code>`) by its name and brand; null for anything else (one
 * of the lifter's own foods is named by the file that carries it). A staple never loads the
 * rest of the catalogue, and only a package's id reads the extract.
 */
export const foodNameById = (id: string, locale: LocaleCode): string | null => {
  const food = catalogFood(id);
  if (food) return locale === 'es' ? food.es : food.en;
  const row = packagedRowById(id);
  return row ? packagedFoodName(row) : null;
};
