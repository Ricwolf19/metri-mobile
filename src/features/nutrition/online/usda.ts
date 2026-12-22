import type { Per100 } from '../foods';
import {
  finite,
  isObject,
  MAX_NAME,
  round1,
  text,
  type Json,
  type OnlineFood,
  type OnlineFoodDetail,
} from './types';

/**
 * USDA FoodData Central through metrifitness.com (`GET /api/foods/search`, `GET /api/foods/<fdcId>`:
 * the web repo's `lib/foods/AGENTS.md`; owner's decision, 2026-12-21, replacing FatSecret). Pure:
 * the paths to ask and the proxy's answers read into `OnlineFood`s. Its shapes are the web's
 * `lib/foods/normalize.ts` (`FoodSummary`, `FoodDetail`, with `source: "usda"` and `dataType`);
 * the fixtures beside this file (`app-*.json`) are byte-for-byte copies of the web's, which its
 * own test holds to that normaliser's output.
 *
 * A hit's energy is always stated, its protein, carbs or fat may be null (USDA leaves one out):
 * kept as unknown, never 0. A food's per 100 g always carries all four (the proxy answers 404
 * otherwise). Only what says it is USDA's is read: a hit without `source: "usda"` or with an id
 * that is not an `fdcId` (digits) is left out, so an answer from a proxy still serving FatSecret
 * is never saved under the wrong source.
 */

/** The proxy's search path for `query` (relative to `API_URL`); its first page only. */
export const usdaSearchPath = (query: string): string =>
  `/api/foods/search?q=${encodeURIComponent(query.trim())}`;

/** The proxy's path for one food. */
export const usdaFoodPath = (id: string): string => `/api/foods/${encodeURIComponent(id)}`;

const FDC_ID = /^\d+$/;

/** USDA's own, by the proxy's word, with an `fdcId`. */
const isUsda = (value: Json): boolean =>
  value.source === 'usda' && FDC_ID.test(text(value.id) ?? '');

/** A macro the hit states, in grams; null when USDA leaves it out (or sends junk). */
const grams = (value: unknown): number | null => {
  const n = finite(value);
  return n != null && n >= 0 ? round1(n) : null;
};

/** One search hit: its numbers are for its serving, as the proxy states them. */
const hitOf = (hit: unknown): OnlineFood | null => {
  if (!isObject(hit) || !isUsda(hit)) return null;
  const ref = text(hit.id);
  const name = text(hit.name);
  const kcal = finite(hit.kcal);
  const serving = isObject(hit.serving) ? hit.serving : null;
  if (!ref || !name || kcal == null || kcal < 0 || !serving) return null;
  const servingGrams = finite(serving.grams);
  return {
    source: 'usda',
    ref,
    name: name.slice(0, MAX_NAME),
    brand: text(hit.brand),
    restaurant: hit.restaurant === true,
    amount: {
      grams: servingGrams != null && servingGrams > 0 ? servingGrams : null,
      text: text(serving.text),
    },
    kcal: Math.round(kcal),
    macros: { proteinG: grams(hit.proteinG), carbsG: grams(hit.carbsG), fatG: grams(hit.fatG) },
    per100: null,
    servingG: null,
  };
};

/** The proxy's search answer, read; a hit it cannot read is left out. */
export const parseUsdaSearch = (body: unknown): OnlineFood[] => {
  const foods = isObject(body) && Array.isArray(body.foods) ? body.foods : [];
  return foods.flatMap((hit) => {
    const food = hitOf(hit);
    return food ? [food] : [];
  });
};

/**
 * One food's answer, read into what a pick saves: per 100 g (fiber 0 when USDA lists none — an
 * own food carries no unknowns) and its serving's grams. Null when the energy or a macro is
 * missing (the proxy answers those 404, so only a bad answer gets here): nothing is saved that
 * would have to be guessed.
 */
export const parseUsdaFood = (body: unknown): OnlineFoodDetail | null => {
  const food = isObject(body) && isObject(body.food) ? body.food : null;
  if (!food || !isUsda(food)) return null;
  const per = isObject(food.per100) ? food.per100 : null;
  if (!per) return null;
  const kcal = finite(per.kcal);
  const proteinG = finite(per.proteinG);
  const carbsG = finite(per.carbsG);
  const fatG = finite(per.fatG);
  if (kcal == null || proteinG == null || carbsG == null || fatG == null) return null;
  const per100: Per100 = {
    kcal: round1(kcal),
    proteinG: round1(proteinG),
    carbsG: round1(carbsG),
    fatG: round1(fatG),
    fiberG: round1(finite(per.fiberG) ?? 0),
  };
  if (Object.values(per100).some((v) => v < 0)) return null;
  const servingG = finite(food.servingG);
  return { per100, servingG: servingG != null && servingG > 0 ? servingG : null };
};
