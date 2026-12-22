import type { LocaleCode } from '@/lib/storage';

import type { Per100 } from '../foods';
import { finite, isObject, macroGrams, MAX_NAME, text, type Json, type OnlineFood } from './types';

/**
 * metrifitness.com's food library (`GET /api/foods/catalog`, the web repo's `lib/foods/AGENTS.md`):
 * the USDA foods named in both languages and the packaged products sold in Mexico (Open Food
 * Facts), searched there with the app's own ranking. So a word finds the same foods here and on the
 * site. Pure: the path to ask and the answer read.
 *
 * Its ids are the app's (`egg-whole`, `fndds-…`, a product's barcode), so a hit usually IS a food
 * this phone can already read (`phoneId`); one added on the web since this build is saved like any
 * online food.
 */

export const librarySearchPath = (query: string, locale: LocaleCode): string =>
  `/api/foods/catalog?q=${encodeURIComponent(query.trim())}&locale=${locale}`;

/** Per 100 g once every macro is stated; the library's list carries no fiber (an own food keeps no
 * unknowns, so it reads 0, as USDA's do). */
const per100Of = (hit: Json, kcal: number): Per100 | null => {
  const [proteinG, carbsG, fatG] = [hit.proteinG, hit.carbsG, hit.fatG].map(finite);
  return proteinG == null || carbsG == null || fatG == null
    ? null
    : { kcal, proteinG, carbsG, fatG, fiberG: 0 };
};

const hitOf = (
  hit: unknown,
  source: 'usda' | 'off',
  ref: (hit: Json) => string | null,
): OnlineFood | null => {
  if (!isObject(hit)) return null;
  const id = ref(hit);
  const name = text(hit.name);
  const kcal = finite(hit.kcal);
  if (!id || !name || kcal == null || kcal < 0) return null;
  return {
    source,
    ref: id,
    phoneId: source === 'off' ? `off:${id}` : id,
    name: name.slice(0, MAX_NAME),
    brand: text(hit.brand),
    restaurant: false,
    amount: { grams: 100, text: null },
    kcal: Math.round(kcal),
    macros: {
      proteinG: macroGrams(hit.proteinG),
      carbsG: macroGrams(hit.carbsG),
      fatG: macroGrams(hit.fatG),
    },
    per100: per100Of(hit, kcal),
    servingG: null,
  };
};

/** The library's answer: its foods first, then its packaged products; what it cannot read is out. */
export const parseLibrary = (body: unknown): OnlineFood[] => {
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
  if (!isObject(body)) return [];
  return [
    ...list(body.foods).map((h) => hitOf(h, 'usda', (f) => text(f.id))),
    ...list(body.packaged).map((h) => hitOf(h, 'off', (f) => text(f.code))),
  ].flatMap((food) => food ?? []);
};
