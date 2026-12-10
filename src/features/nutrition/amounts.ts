import { trimFloat } from '@/lib/numbers';

import type { Portion } from './foods';

/**
 * How an amount of a food is COUNTED (2026-12-10): in grams, in the food's serving, or in one of
 * its household portions ("1 slice", "1 cup") — what the food detail, a recipe's ingredient and a
 * saved meal's food offer, and what a diary row reads ("2 × 1 slice"). A unit is known by its
 * WEIGHT, `unitG`: the grams ONE of it weighs, `GRAM_UNIT` for grams (stored on `food_logs`,
 * `saved_meal_items` and `recipe_items`). Every equivalence between two units is the food's own —
 * its serving's grams and its portions' (USDA's household measures) — never a guess.
 */

/** `unitG` of an amount counted in grams. */
export const GRAM_UNIT = 1;

/** An amount as it is stored: to the tenth of a gram. */
export const tenth = (n: number): number => Math.round(n * 10) / 10;

/** Two weights the same at the tenth of a gram every amount is stored to. */
export const sameWeight = (a: number, b: number): boolean => Math.abs(a - b) < 0.05;

/**
 * Whether a weight can name a unit of its own. A unit is known by its weight alone, so one that
 * weighs a gram ("1 cracker", "1 nut", a sweetener's 1 g serving — some 60 catalogue foods) IS
 * the gram: listed apart, it would be a second "1" beside Grams that no pick could tell from it.
 */
const countsApart = (g: number): boolean => g > 0 && !sameWeight(g, GRAM_UNIT);

/** What a food is counted in besides grams: its serving and its household portions. */
export type FoodUnits = { servingG: number; portions?: readonly Portion[] };

/** One way to count an amount of a food. A portion's `text` is USDA's English: `portionText`
 * writes it in the app's language. */
export type UnitChoice =
  | { kind: 'grams'; unitG: number }
  | { kind: 'serving'; unitG: number }
  | { kind: 'portion'; unitG: number; text: string };

const GRAMS: UnitChoice = { kind: 'grams', unitG: GRAM_UNIT };

/**
 * The units a food's amount can be counted in, as the detail lists them: its serving (unless a
 * household portion weighs as much — the portion names it better), every portion, then grams;
 * each weight once, so a picker's values never repeat (a unit weighing a gram is the gram,
 * `countsApart`). A food nobody knows any more counts in grams alone.
 */
export const unitChoices = (food: FoodUnits | null): UnitChoice[] => {
  const portions = (food?.portions ?? []).filter((p) => countsApart(p.grams));
  const out: UnitChoice[] = [];
  if (
    food &&
    countsApart(food.servingG) &&
    !portions.some((p) => sameWeight(p.grams, food.servingG))
  ) {
    out.push({ kind: 'serving', unitG: food.servingG });
  }
  for (const p of portions) out.push({ kind: 'portion', unitG: p.grams, text: p.text });
  out.push(GRAMS);
  return out;
};

/**
 * The unit a stored amount reads in. A stored `unitG` names it — one the food no longer lists
 * still counts as a serving of that weight, since the weight is the record; with none stored (a
 * quick add, an import, an amount logged before units were kept) the amount reads as the unit it
 * weighs exactly one of, as the detail always opened an entry, else as grams.
 */
export const unitOf = (
  grams: number,
  unitG: number | null,
  choices: readonly UnitChoice[],
): UnitChoice => {
  const counted = choices.filter((c) => c.kind !== 'grams');
  if (unitG != null) {
    if (sameWeight(unitG, GRAM_UNIT)) return GRAMS;
    return counted.find((c) => sameWeight(c.unitG, unitG)) ?? { kind: 'serving', unitG };
  }
  return counted.find((c) => sameWeight(c.unitG, grams)) ?? GRAMS;
};

/** How many of a unit an amount is, to two decimals ("1.5" servings); grams stay as they are. */
export const countIn = (grams: number, unitG: number): number =>
  sameWeight(unitG, GRAM_UNIT) ? grams : trimFloat(grams / unitG, 2);

/**
 * The unit a food row's amount stands for: the household portion that weighs it, else the food's
 * serving when it is that — the units the detail opens the same amount in — else grams. A row's
 * + logs ONE of its amount, so a second + is one more of the same unit.
 */
export const namedUnit = (grams: number, food: FoodUnits): number => {
  const portion = (food.portions ?? []).find((p) => p.grams > 0 && sameWeight(p.grams, grams));
  if (portion) return portion.grams;
  return food.servingG > 0 && sameWeight(food.servingG, grams) ? food.servingG : GRAM_UNIT;
};

/**
 * What a diary row says of an entry's amount: grams, or a count of its unit (`unitOf`) — a
 * portion ("2 × 1 slice"), else a serving ("2 servings"). `food` is null for a food that has no
 * household portions (the lifter's own, a package, a recipe: a unit there is its serving) and
 * `undefined` for a catalogue food not read yet — its unit then waits, and the row reads grams.
 */
export type AmountReading =
  | { kind: 'grams'; grams: number }
  | { kind: 'serving'; grams: number; count: number }
  | { kind: 'portion'; grams: number; count: number; text: string };

export const readAmount = (
  entry: { grams: number | null; unitG: number | null },
  food: FoodUnits | null | undefined,
): AmountReading | null => {
  const { grams, unitG } = entry;
  if (grams == null) return null;
  if (food === undefined || (unitG != null && sameWeight(unitG, GRAM_UNIT))) {
    return { kind: 'grams', grams };
  }
  const unit = unitOf(grams, unitG, unitChoices(food));
  if (unit.kind === 'grams') return { kind: 'grams', grams };
  const count = countIn(grams, unit.unitG);
  return unit.kind === 'portion'
    ? { kind: 'portion', grams, count, text: unit.text }
    : { kind: 'serving', grams, count };
};
