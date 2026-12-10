import type { FoodLog } from '@/db/schema';

import { GRAM_UNIT, sameWeight, tenth } from './amounts';
import { mealOf, sumTotals, type Totals } from './diary';

/**
 * The same food twice in a meal is ONE entry (owner's report, 2026-12-10: two slices of pizza
 * logged one at a time read as two rows; one row, "2 slices", is what was eaten). Pure: the repo
 * joins on write (`food-log.repo.ts`), the diary reads rows that were never joined as one
 * (`groupEntries`). Variants stay apart: another food (another id), or the same food counted in
 * another unit — "1 slice" and "100 g" of a pizza are two rows. A quick add has no food and no
 * weight: it never joins.
 */

/** What a join compares: the food, the weight, and the unit it was counted in (`amounts.ts`). */
export type Amount = { foodId: string | null; grams: number | null; unitG: number | null };

/**
 * How many of `unitG` an amount is when it is a WHOLE number of them, else null. Each counted
 * step is stored to the tenth of a gram, so a count of n may sit n × 0.05 g off.
 */
export const wholeCount = (grams: number, unitG: number): number | null => {
  if (unitG <= GRAM_UNIT) return null;
  const n = Math.round(grams / unitG);
  return n >= 1 && Math.abs(grams - n * unitG) <= 0.05 * n + 1e-9 ? n : null;
};

/**
 * The unit an amount is counted in, for a join with another counted in `other`: its own when it
 * was stored; else — an amount logged before units were kept, an import, a meal idea's grams —
 * the other's unit when the amount is a whole number of it (a "2 slices" from before reads as
 * slices), else grams, as the diary always showed it.
 */
const unitFor = (a: Amount, other: number | null): number =>
  a.unitG ??
  (other != null && a.grams != null && wholeCount(a.grams, other) != null ? other : GRAM_UNIT);

/** Whether an amount added joins an entry: the same food, both weighed, the same unit. */
export const joins = (held: Amount, add: Amount): boolean =>
  held.foodId != null &&
  held.foodId === add.foodId &&
  held.grams != null &&
  held.grams > 0 &&
  add.grams != null &&
  add.grams > 0 &&
  sameWeight(unitFor(held, add.unitG), unitFor(add, held.unitG));

/** The entry of a meal an add joins: the first logged of those it would. */
export const joinTarget = <T extends Amount>(held: readonly T[], add: Amount): T | undefined =>
  held.find((h) => joins(h, add));

type Snapshot = Amount & Totals;

/**
 * An entry grown by an add that joins it: the grams summed, the unit kept (or learned from the
 * add, for an entry that never said), and the two SNAPSHOTS summed — each part was scaled from
 * the food when it was logged, so what was eaten first keeps its numbers even if the lifter's own
 * food changed between (the same as rescaling from the food while it has not).
 */
export const joined = (
  held: Snapshot,
  add: Snapshot,
): Pick<Snapshot, 'grams' | 'unitG'> & Totals => ({
  grams: tenth((held.grams ?? 0) + (add.grams ?? 0)),
  unitG: held.unitG ?? add.unitG,
  ...sumTotals([held, add]),
});

/**
 * An entry as the diary lists it: a row, with the ids of the rows read into it (`merged`, oldest
 * first; empty for most) — rows of the same food and unit in one meal that were never joined on
 * write: logged before entries joined (2026-12-10), or arriving apart (another device's, an
 * import's). Saving or removing it writes them back as one (`saveEntry`, `removeEntry`).
 */
export type DiaryEntry = FoodLog & { merged: readonly string[] };

/**
 * A day's entries as the diary shows them: within a meal, a row an earlier one would have joined
 * reads into it — its amount and totals summed, at the first one's place and id. A display merge,
 * never a write behind the lifter's back: a repair at launch would delete rows another device may
 * still be changing, and would run again for every pair sync brings.
 */
export const groupEntries = (entries: readonly FoodLog[]): DiaryEntry[] => {
  const out: DiaryEntry[] = [];
  for (const e of entries) {
    const at = out.findIndex((g) => mealOf(g.meal) === mealOf(e.meal) && joins(g, e));
    if (at < 0) {
      out.push({ ...e, merged: [] });
      continue;
    }
    const g = out[at];
    out[at] = { ...g, ...joined(g, e), merged: [...g.merged, e.id] };
  }
  return out;
};
