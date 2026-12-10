import type { Per100 } from '../foods';
import {
  finite,
  isObject,
  MAX_NAME,
  round1,
  text,
  type OnlineFood,
  type OnlineFoodDetail,
} from './types';

/**
 * FatSecret through metrifitness.com (`GET /api/foods/search`, `GET /api/foods/<id>`: the web
 * repo's `lib/foods/AGENTS.md`), for account holders only — the key stays on the server. Pure:
 * the paths to ask and the proxy's answers read into `OnlineFood`s. Its shapes are the web's
 * `lib/foods/normalize.ts`; the fixtures beside this file are that module's output.
 */

/** The proxy's search path for `query` (relative to `API_URL`). */
export const fsSearchPath = (query: string): string =>
  `/api/foods/search?q=${encodeURIComponent(query.trim())}`;

/** The proxy's path for one food. */
export const fsFoodPath = (id: string): string => `/api/foods/${encodeURIComponent(id)}`;

/** One search hit: its numbers are for its serving, as FatSecret's summary states them. */
const hitOf = (hit: unknown): OnlineFood | null => {
  if (!isObject(hit)) return null;
  const ref = text(hit.id);
  const name = text(hit.name);
  const kcal = finite(hit.kcal);
  const serving = isObject(hit.serving) ? hit.serving : null;
  if (!ref || !name || kcal == null || kcal < 0 || !serving) return null;
  const grams = finite(serving.grams);
  return {
    source: 'fatsecret',
    ref,
    name: name.slice(0, MAX_NAME),
    brand: text(hit.brand),
    restaurant: hit.restaurant === true,
    amount: { grams: grams != null && grams > 0 ? grams : null, text: text(serving.text) },
    kcal: Math.round(kcal),
    per100: null,
    servingG: null,
  };
};

/** The proxy's search answer, read; a hit it cannot read is left out. */
export const parseFsSearch = (body: unknown): OnlineFood[] => {
  const foods = isObject(body) && Array.isArray(body.foods) ? body.foods : [];
  return foods.flatMap((hit) => {
    const food = hitOf(hit);
    return food ? [food] : [];
  });
};

/**
 * One food's answer, read into what a pick saves: per 100 g (fiber 0 when FatSecret lists none —
 * an own food carries no unknowns) and its serving's grams. Null when the energy or a macro is
 * missing: nothing is saved that would have to be guessed.
 */
export const parseFsFood = (body: unknown): OnlineFoodDetail | null => {
  const food = isObject(body) && isObject(body.food) ? body.food : null;
  const per = food && isObject(food.per100) ? food.per100 : null;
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
  const servingG = food ? finite(food.servingG) : null;
  return { per100, servingG: servingG != null && servingG > 0 ? servingG : null };
};
