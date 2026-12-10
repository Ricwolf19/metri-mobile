import type { FoodLog } from '@/db/schema';
import type { TFunction } from '@/i18n';
import type { LocaleCode } from '@/lib/storage';

import { GRAM_UNIT, sameWeight, tenth, type AmountReading, type UnitChoice } from './amounts';
import type { LabelExtras, Per100, Portion } from './foods';
import { portionText } from './portions';

/**
 * The pure half of logging a food — what the add sheet's rows and the food detail write and
 * compute. The writes are `food-log.repo.ts`.
 */

/**
 * A name as a row shows it: the food, and its variant in parentheses. The catalogue writes the
 * variant after the first comma ("White rice, raw", "Atún, enlatado en agua"); a name without one
 * stays whole.
 */
export const foodTitle = (name: string): { name: string; variant: string | null } => {
  const at = name.indexOf(',');
  const head = at > 0 ? name.slice(0, at).trim() : '';
  const tail = at > 0 ? name.slice(at + 1).trim() : '';
  return head && tail ? { name: head, variant: tail } : { name, variant: null };
};

/**
 * Food ids most recently logged, newest first, each once at the amount last logged (100 g when
 * none was) — what people eat is mostly what they ate last week, so this list is the fastest path
 * to an entry. An entry counted in a serving or a household portion offers ONE of it (2026-12-10:
 * the same food added twice to a meal is one entry, "2 slices", so its grams are no longer what
 * one + logged; a second + makes it two again). `rows` are `recentEntriesQuery`'s, newest first.
 */
export const recentFoods = (
  rows: readonly { foodId: string | null; grams: number | null; unitG?: number | null }[],
  limit: number,
): { foodId: string; grams: number }[] => {
  const seen = new Map<string, number>();
  for (const r of rows) {
    if (seen.size >= limit) break;
    if (!r.foodId || seen.has(r.foodId)) continue;
    // Any unit but the gram, one lighter than a gram included ("1 nut", 0.5 g).
    const unit = r.unitG != null && r.unitG > 0 && !sameWeight(r.unitG, GRAM_UNIT) ? r.unitG : null;
    seen.set(r.foodId, unit ?? r.grams ?? 100);
  }
  return [...seen].map(([foodId, grams]) => ({ foodId, grams }));
};

/**
 * An amount a row offers: the food's own serving ("1 serving (158 g)"), one of its household
 * portions ("1 cup (240 g)", `label` in the app's language) or plain grams.
 */
export type Serving = { grams: number; named: boolean; label?: string };

/** A household portion as the screens show it: its weight and its description in the app's language. */
export type PortionLabel = { grams: number; label: string };

/** A food's household portions in the app's language (`portionText`), lightest first. */
export const portionLabels = (
  portions: readonly Portion[] | undefined,
  locale: LocaleCode,
): PortionLabel[] =>
  (portions ?? []).map((p) => ({ grams: p.grams, label: portionText(p.text, locale) }));

/** How many household portions a row's ▾ cycles through; the detail lists them all. */
const ROW_PORTIONS = 4;

/**
 * The amounts a row cycles through, the first being its default: what was logged last time (the
 * History tab), the food's serving, its first household portions, and 100 g — each amount once,
 * named as a portion when one weighs that much ("1 cup (240 g)"), else as the food's serving. A
 * serving of exactly 100 g is just "100 g".
 */
export const servingsFor = (
  servingG: number,
  lastGrams?: number | null,
  portions: readonly PortionLabel[] = [],
): Serving[] => {
  const named = servingG > 0 && servingG !== 100 ? tenth(servingG) : null;
  const shown = portions.slice(0, ROW_PORTIONS);
  const out: Serving[] = [];
  for (const raw of [lastGrams ?? null, servingG, ...shown.map((p) => p.grams), 100]) {
    if (raw == null || !Number.isFinite(raw) || raw <= 0) continue;
    const grams = tenth(raw);
    if (out.some((s) => s.grams === grams)) continue;
    const label = portions.find((p) => tenth(p.grams) === grams)?.label;
    out.push(label ? { grams, named: true, label } : { grams, named: grams === named });
  }
  return out;
};

export const servingText = (serving: Serving, t: TFunction): string =>
  serving.label
    ? t('foodLog.portionAmount', { portion: serving.label, g: serving.grams })
    : serving.named
      ? t('foodLog.oneServing', { g: serving.grams })
      : t('foodLog.gramsAmount', { g: serving.grams });

/** A unit as a picker lists it: "Servings (158 g)", "1 cup (240 g)", "Grams". */
export const unitLabel = (unit: UnitChoice, t: TFunction, locale: LocaleCode): string =>
  unit.kind === 'grams'
    ? t('foodLog.unitGrams')
    : unit.kind === 'portion'
      ? t('foodLog.portionAmount', { portion: portionText(unit.text, locale), g: unit.unitG })
      : t('foodLog.unitServing', { g: unit.unitG });

/**
 * An entry's amount as a diary row reads it (`readAmount`): "214 g", "1 serving (158 g)",
 * "2 servings (316 g)", "1 slice (107 g)", "2 × 1 slice (214 g)" — the grams whole, as the row
 * always showed them.
 */
export const amountText = (amount: AmountReading, t: TFunction, locale: LocaleCode): string => {
  const g = Math.round(amount.grams);
  if (amount.kind === 'grams') return t('foodLog.gramsAmount', { g });
  if (amount.kind === 'serving') {
    return amount.count === 1
      ? t('foodLog.oneServing', { g })
      : t('foodLog.servingsAmount', { n: amount.count, g });
  }
  const portion = portionText(amount.text, locale);
  return amount.count === 1
    ? t('foodLog.portionAmount', { portion, g })
    : t('foodLog.portionCount', { n: amount.count, portion, g });
};

/**
 * What logging a food says, spoken behind the sheet that logged it: where it went — or, when the
 * meal already held that food in that unit and the entry grew (`food-merge.ts`), that it joined
 * it, so nobody looks for a second row.
 */
export const loggedText = (t: TFunction, joined: boolean, food: string, meal: string): string =>
  joined ? t('foodLog.addedJoined', { food, meal }) : t('foodLog.addedTo', { meal });

/**
 * A value's share of its daily target as a whole percent ("443 kcal (18%)"), or null with no
 * target to measure against — then nothing is shown, never a made-up 0 %.
 */
export const targetShare = (value: number, target: number | null | undefined): number | null =>
  target != null && target > 0 && Number.isFinite(value)
    ? Math.round((Math.max(0, value) / target) * 100)
    : null;

/** How the detail's amount is counted: servings of the food, or grams. */
export type AmountUnit = 'serving' | 'g';

/** The grams an amount means, to a tenth; null for an amount that is not one. */
export const gramsFor = (
  amount: number | null,
  unit: AmountUnit,
  servingG: number,
): number | null => {
  if (amount == null || !Number.isFinite(amount) || amount <= 0) return null;
  const grams = tenth(unit === 'serving' ? amount * servingG : amount);
  return grams > 0 ? grams : null;
};

/**
 * The label's extras for an amount: each known value scaled from its per-100 g (sugars and
 * saturated fat to a tenth of a gram, sodium to the milligram); unknown stays null.
 */
export const scaleExtras = (per100: LabelExtras, grams: number): LabelExtras => {
  const k = Math.max(0, grams) / 100;
  const at = (v: number | null, round: (n: number) => number) => (v == null ? null : round(v * k));
  return {
    sugarsG: at(per100.sugarsG, tenth),
    satFatG: at(per100.satFatG, tenth),
    sodiumMg: at(per100.sodiumMg, Math.round),
  };
};

/** Energy as a label prints it beside the calories: kJ, 4.184 to the kcal. */
export const kilojoules = (kcal: number): number => Math.round(kcal * 4.184);

type Snapshot = Pick<
  FoodLog,
  'foodId' | 'grams' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG'
>;

/**
 * What 100 g of a LOGGED entry holds, to change its amount: the food behind it while it is known
 * (the catalogue, the lifter's own food), else the entry's own snapshot divided out — a deleted
 * own food or an imported row still rescales. Null for a quick add: it has no weight to scale.
 */
export const entryBasis = (entry: Snapshot, food: Per100 | null): Per100 | null => {
  if (food) return food;
  if (entry.grams == null || entry.grams <= 0) return null;
  const k = 100 / entry.grams;
  return {
    kcal: entry.kcal * k,
    proteinG: entry.proteinG * k,
    carbsG: entry.carbsG * k,
    fatG: entry.fatG * k,
    fiberG: entry.fiberG * k,
  };
};

/**
 * An entry's fiber, or null when nobody ever said it: a quick add never asks for fiber and an
 * imported row may leave it out, both storing 0 — shown as "—", never as a measured zero. A food
 * behind the entry means the 0 is the food's own.
 */
export const knownFiber = (entry: Pick<FoodLog, 'foodId' | 'fiberG'>): number | null =>
  entry.foodId == null && entry.fiberG === 0 ? null : entry.fiberG;
