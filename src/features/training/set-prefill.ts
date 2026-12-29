import type { LoadDetail } from '@/db/schema';
import { kgToLb } from '@/features/bmr/calc';
import { numberText, type NumberStyle } from '@/lib/number-format';
import { formatNumber, roundHalf, snapTo, trimFloat } from '@/lib/numbers';
import type { Units } from '@/lib/storage';

import { isBeginnerPreset } from './programs';

/**
 * The numbers that seed the live set row. These helpers exist so the set-logging
 * path never silently rounds or substitutes what the lifter typed: drafts are
 * strings, a bump keeps the typed value exact to the cent (two decimals, the
 * most any load reads), and only the SEED converts units.
 */

/** `current + delta` to two decimals, clamped at 0, never rounded to a plate increment. */
export const bumpValue = (current: number, delta: number): string => {
  if (!Number.isFinite(current)) return formatNumber(Math.max(0, delta));
  return formatNumber(Math.max(0, current + delta));
};

/** How close a value must sit to a two-decimal number to be one: past a lb ⇄ kg round trip's float noise only. */
const TYPED_EPS = 1e-9;

/**
 * A stored load in the active unit — for the seed AND for every logged value
 * the screen shows. A value that is a clean two-decimal number in this unit is
 * the number the lifter typed there (an exact 13.37 kg off the sheet, a 30 lb
 * stored as kg) and stays exactly that: rounding it showed 13.25 and seeded the
 * next set with it. Only a value converted from the other unit reads at the
 * unit's smallest step: the nearest half in lb (60 kg reads 132.5, the number
 * that goes on the bar, not the arithmetic behind it) and the nearest quarter
 * in kg, because a side snaps to 0.25 kg and a one-post machine with a 1.25
 * plate totals 21.25, not 21.5.
 */
export const weightValue = (kg: number, unit: Units): number => {
  const shown = unit === 'lb' ? kgToLb(kg) : kg;
  const typed = trimFloat(shown, 2);
  if (Math.abs(shown - typed) < TYPED_EPS) return typed;
  return unit === 'lb' ? roundHalf(shown) : snapTo(shown, 0.25);
};

/** `weightValue` as the screen writes it, in the lifter's number style ("1,102.5"). */
export const weightText = (kg: number, unit: Units, style: NumberStyle): string =>
  numberText(weightValue(kg, unit), style, { maxDecimals: 2 });

/** `weightValue` as a row's draft holds it: machine text, never grouped ("1102.5"). */
export const weightDraft = (kg: number, unit: Units): string =>
  formatNumber(weightValue(kg, unit), 2);

export type PriorSet = { weightKg: number; reps: number; load?: LoadDetail | null };

/**
 * The set of the previous session that seeds set `index` when nothing here does: the
 * same ordinal, or the previous session's last set once this one runs longer.
 * `previous` holds WORKING sets only, in order — `set_logs.set_number` counts
 * warm-ups too, so callers filter before indexing.
 */
export const previousSetFor = <T extends PriorSet>(
  previous: readonly T[],
  index: number,
): T | null => previous[index] ?? previous[previous.length - 1] ?? null;

/**
 * What working-set row `index` starts with. Set 1 opens on set 1 of the
 * previous session of this exercise — weight, reps and plates. Every later
 * set opens on the set JUST LOGGED here: the current session is the source of
 * truth once it has a number (the lifter who added a rep or 2.5 kg keeps it),
 * and the previous session only serves as the reference ("Last training"). The
 * reps follow the logged set too, unless the plan steps the reps on this row
 * (a false pyramid 8-6-4), when the plan's number wins. With nothing logged
 * yet past set 1 (every set deleted) history serves as for set 1, then a plain
 * 8-rep row with no weight.
 */
export const nextSetPrefill = (input: {
  /** 0-based ordinal of the working set being seeded. */
  index: number;
  /** Planned reps for this row, when the prescription defines them. */
  planReps: number | undefined;
  /** Planned reps of the row before this one; a difference is a pyramid step. */
  prevPlanReps: number | undefined;
  /** Working sets of the previous completed session of this exercise, in order. */
  previous: readonly PriorSet[];
  /** Working (non-warm-up) sets logged this session, in order. */
  logged: readonly PriorSet[];
}): { weightKg: number | null; reps: number; load: LoadDetail | null } => {
  const { index, planReps, prevPlanReps, previous, logged } = input;
  const justDone = logged[logged.length - 1];
  if (index > 0 && justDone) {
    const pyramidStep = planReps != null && planReps !== prevPlanReps;
    return {
      weightKg: justDone.weightKg,
      reps: pyramidStep ? planReps : justDone.reps,
      load: justDone.load ?? null,
    };
  }
  const ref = previousSetFor(previous, index);
  // The previous detail rides along (same plates as last time); `reconcileLoad`
  // still checks it adds up to whatever the row ends up holding.
  if (ref) return { weightKg: ref.weightKg, reps: ref.reps, load: ref.load ?? null };
  if (justDone)
    return {
      weightKg: justDone.weightKg,
      reps: planReps ?? justDone.reps,
      load: justDone.load ?? null,
    };
  return { weightKg: null, reps: planReps ?? 8, load: null };
};

/**
 * Whether the live row opens prefilled (`nextSetPrefill`). The lifter's own
 * on/off wins; left automatic, it is OFF on a beginner preset (`isBeginnerPreset`:
 * Foundations and the 3- and 4-day home plans) — a beginner learns more by
 * filling every set by hand than by confirming numbers the app put there — and
 * on everywhere else. `templateId` is the program the session
 * belongs to (an enrolled copy keeps its template's id on `routines.program_id`).
 */
export const prefillEnabled = (
  choice: boolean | null,
  templateId: string | null | undefined,
): boolean => choice ?? !isBeginnerPreset(templateId);
