import { parseDecimal } from '@/lib/numbers';

import {
  countIn,
  GRAM_UNIT,
  sameWeight,
  tenth,
  unitChoices,
  unitOf,
  type FoodUnits,
} from './amounts';
import { scale, type Totals } from './diary';
import { entryBasis, gramsFor } from './food-log';
import type { Per100 } from './foods';
import type { FoodLine } from './saved-meals.repo';

/**
 * A food line being edited — a recipe's ingredient, a saved meal's food — pure: its amount as
 * typed IN ITS UNIT (grams, the food's serving, a household portion: `amounts.ts`, 2026-12-10),
 * and what 100 g of it holds so a new amount rescales it (from its own snapshot, the way an
 * entry is rescaled when its food is gone, `entryBasis`). A quick add has no weight: its numbers
 * stay as they were typed, and only a scale of the whole moves them.
 */
export type LineDraft = {
  /** The row's React key: stable while lines come and go. */
  key: string;
  foodId: string | null;
  name: string;
  /** The amount as typed, counted in `unitG`; empty for a quick add. */
  amount: string;
  /** The grams one of the amount's unit weighs: `GRAM_UNIT` for grams. */
  unitG: number;
  /**
   * The grams the amount stands for while it reads as a unit switch or a scale wrote it: those
   * round ("3.33" servings of 30 g for 100 g), so until it is typed over the amount means these
   * grams EXACTLY, and switching back gives 100 g, not 99.9.
   */
  exact: { amount: string; grams: number } | null;
  /** 100 g of it; null for a quick add. */
  per100: Per100 | null;
  /** A quick add's own numbers. */
  fixed: Totals | null;
};

/** Past this, an amount is a typo rather than a portion. */
const MAX_LINE_GRAMS = 10_000;

/** A weight as a line keeps it: a real amount (0.1 g steps) up to the limit, or null. */
const realGrams = (g: number | null): number | null =>
  g != null && Number.isFinite(g) && g > 0 && g <= MAX_LINE_GRAMS ? tenth(g) : null;

/** Typed grams as a real amount (0.1 g steps), or null. */
export const lineGrams = (raw: string): number | null => realGrams(parseDecimal(raw));

/** The grams a draft's amount means in its unit, or null while it is not one. */
export const draftGrams = (draft: Pick<LineDraft, 'amount' | 'unitG' | 'exact'>): number | null => {
  if (draft.exact && draft.exact.amount === draft.amount) return draft.exact.grams;
  if (sameWeight(draft.unitG, GRAM_UNIT)) return lineGrams(draft.amount);
  return realGrams(gramsFor(parseDecimal(draft.amount), 'serving', draft.unitG));
};

/** An amount written in a unit: the grams, or the count of the unit, standing for `grams`. */
const amountIn = (grams: number, unitG: number): Pick<LineDraft, 'amount' | 'exact'> => {
  const amount = String(countIn(grams, unitG));
  return { amount, exact: sameWeight(unitG, GRAM_UNIT) ? null : { amount, grams } };
};

/**
 * A stored line, ready to edit, in the unit it was stored in — or, for a line stored before
 * units were kept, the unit it weighs exactly one of (`unitOf`); `food` is what it is counted in
 * (null when it is no longer known: grams then).
 */
export const draftFromLine = (
  line: FoodLine,
  key: string,
  food: FoodUnits | null = null,
): LineDraft => {
  const per100 = entryBasis(line, null);
  const base = { key, foodId: line.foodId, name: line.name, per100 };
  if (!per100 || line.grams == null) {
    return {
      ...base,
      amount: '',
      unitG: GRAM_UNIT,
      exact: null,
      fixed: {
        kcal: line.kcal,
        proteinG: line.proteinG,
        carbsG: line.carbsG,
        fatG: line.fatG,
        fiberG: line.fiberG,
      },
    };
  }
  const unitG = unitOf(line.grams, line.unitG ?? null, unitChoices(food)).unitG;
  return { ...base, ...amountIn(line.grams, unitG), unitG, fixed: null };
};

/**
 * The draft as its form compares and saves it (`normalize`): the row key dropped (a food removed
 * and added back is no change) and the amount written from the grams it means in its unit, so
 * the "1" cup a switch wrote and a "1" typed are one line — still meaning those grams.
 */
export const settledDraft = (draft: LineDraft): LineDraft => {
  const grams = draftGrams(draft);
  return {
    ...draft,
    key: '',
    ...(grams == null
      ? { amount: draft.amount.trim(), exact: null }
      : amountIn(grams, draft.unitG)),
  };
};

/** The line with a new amount typed in its unit. */
export const withAmount = (draft: LineDraft, amount: string): LineDraft => ({ ...draft, amount });

/**
 * The line counted in another unit, the SAME grams written in it (the food's own equivalence:
 * its serving's and portions' weights) — "1 cup" becomes "158" grams, and back "1".
 */
export const withUnit = <D extends Pick<LineDraft, 'amount' | 'unitG' | 'exact'>>(
  draft: D,
  unitG: number,
): D => {
  const grams = draftGrams(draft);
  return grams == null
    ? { ...draft, unitG, exact: null }
    : { ...draft, unitG, ...amountIn(grams, unitG) };
};

/**
 * The line scaled by `factor`, in its own unit ("2 eggs" × 1.5 is "3 eggs"): a weighed food's
 * grams, or a quick add's own numbers. Null when its amount is not one yet.
 */
const scaleDraft = (draft: LineDraft, factor: number): LineDraft | null => {
  if (draft.fixed) return { ...draft, fixed: scaleTotals(draft.fixed, factor) };
  const grams = draftGrams(draft);
  const next = grams == null ? null : realGrams(grams * factor);
  return next == null ? null : { ...draft, ...amountIn(next, draft.unitG) };
};

/** Every line scaled by `factor`, or null when one of them cannot be (an amount not one yet,
 * or one that would leave the limits). */
export const scaleDrafts = (drafts: readonly LineDraft[], factor: number): LineDraft[] | null => {
  if (!Number.isFinite(factor) || factor <= 0) return null;
  const out = drafts.map((d) => scaleDraft(d, factor));
  return out.every((d) => d != null) ? (out as LineDraft[]) : null;
};

/** A quick add's numbers times `factor`, rounded as stored (whole kcal, macros to a tenth). */
const scaleTotals = (t: Totals, factor: number): Totals => ({
  kcal: Math.round(t.kcal * factor),
  proteinG: tenth(t.proteinG * factor),
  carbsG: tenth(t.carbsG * factor),
  fatG: tenth(t.fatG * factor),
  fiberG: tenth(t.fiberG * factor),
});

/** The line as it would be stored, or null while its amount is not one. */
export const lineFromDraft = (draft: LineDraft): FoodLine | null => {
  if (draft.per100) {
    const grams = draftGrams(draft);
    return grams == null
      ? null
      : {
          foodId: draft.foodId,
          name: draft.name,
          grams,
          unitG: draft.unitG,
          ...scale(draft.per100, grams),
        };
  }
  return draft.fixed
    ? { foodId: draft.foodId, name: draft.name, grams: null, unitG: null, ...draft.fixed }
    : null;
};

/** Every line as stored, or null when one of them is not ready (or there are none). */
export const linesFromDrafts = (drafts: readonly LineDraft[]): FoodLine[] | null => {
  const lines = drafts.map(lineFromDraft);
  return lines.length && lines.every((l) => l != null) ? (lines as FoodLine[]) : null;
};

/**
 * Stored lines scaled by `factor` (a saved meal logged at 1.5 of itself): each weighed food's
 * grams, rescaled from its own snapshot; a quick add's numbers. The unit is kept.
 */
export const scaleLines = (lines: readonly FoodLine[], factor: number): FoodLine[] =>
  lines.map((line) => {
    const basis = entryBasis(line, null);
    if (!basis || line.grams == null) return { ...line, ...scaleTotals(line, factor) };
    const grams = tenth(line.grams * factor);
    return { ...line, grams, ...scale(basis, grams) };
  });
