import type { FoodSource } from '@/db/schema';

import type { Per100 } from '../foods';

/**
 * One result of the opt-in online food search (`src/features/nutrition/AGENTS.md`, "Online food
 * search"), read from either source into one shape. It is NOT a `Food` until it is picked:
 * picking saves it as one of the lifter's own foods (`saveOnlineFood`), which the search, the
 * detail and the diary already know.
 */
export type OnlineFood = {
  source: FoodSource;
  /** The source's own id: an Open Food Facts barcode, a USDA `fdcId`. */
  ref: string;
  /** The id this phone may already know the food by (metrifitness.com's library shares the app's
   * ids): the pick opens that food and saves nothing. */
  phoneId?: string;
  name: string;
  /** The brand, or the restaurant chain; null for a generic food. */
  brand: string | null;
  /** A restaurant chain's (the proxy's flag: always false for USDA's foods). */
  restaurant: boolean;
  /** The amount the row's energy is for: its grams when known, else the source's own words
   * ("1 sandwich"). */
  amount: { grams: number | null; text: string | null };
  /** Energy of `amount`, kcal. */
  kcal: number;
  /** Protein, carbs and fat of `amount`, grams; null where the source does not say (a USDA hit
   * may leave one out), shown as unknown, never as 0. */
  macros: OnlineMacros;
  /** Per 100 g when the result carries it (the library's); a USDA hit's comes with its detail,
   * read when it is picked. */
  per100: Per100 | null;
  /** The package's or the restaurant's own serving, in grams, when known. */
  servingG: number | null;
};

type OnlineMacros = {
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
};

/** What a picked USDA food adds to its hit: per 100 g and its serving's grams. */
export type OnlineFoodDetail = { per100: Per100; servingG: number | null };

/** The longest name kept, as the food import's (`food-import.ts`, `LIMIT.name`). */
export const MAX_NAME = 120;

/** A source's JSON object. The readers below are the two parsers' (`library.ts`, `usda.ts`). */
export type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A string the source sent, trimmed; null when absent or blank. */
export const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

/** A number the source sent, when it is one and finite. */
export const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export const round1 = (n: number): number => Math.round(n * 10) / 10;

/** A macro a source states, in grams; null when it leaves it out (or sends junk). */
export const macroGrams = (value: unknown): number | null => {
  const n = finite(value);
  return n != null && n >= 0 ? round1(n) : null;
};
