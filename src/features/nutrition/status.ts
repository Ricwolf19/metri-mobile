import type { TFunction, TranslationKey } from '@/i18n';

import type { Totals } from './diary';
import { fiberGoal, type NutrientKey, type NutrientRow, type Targets } from './reports';

/**
 * How far a day's calories and macros sit from their targets, at a glance (owner's call,
 * 2026-12-10, overriding "no red on food"): within 10 % of the target is GOOD, 10–20 % off is
 * CAUTION, more than 20 % off is ALERT — an excess and a shortfall alike. Pure, so the bands are
 * tested without a screen; `nutrition/colors.ts` maps each level to its token, and every screen
 * says the level in words beside the colour (`StatusTag`).
 *
 * A day is judged only once it can be: TODAY is still being eaten, so a shortfall is not one yet
 * and only an excess is flagged; a day AHEAD is planned, never judged; a day with nothing logged
 * is unknown, never a shortfall of everything.
 */

export type StatusLevel = 'good' | 'caution' | 'alert';

export type FoodStatus = {
  level: StatusLevel;
  /** Which side of the target; `over` when exactly on it. */
  direction: 'over' | 'under';
  /** How far off, in whole percent of the target. */
  percent: number;
};

/** When the day stands against today: the rule that judges it differs. */
export type DayTense = 'past' | 'today' | 'future';

/** Within this many percent of the target, either way: good. */
const GOOD_WITHIN = 10;
/** Past `GOOD_WITHIN` up to this many percent: caution; past it: alert. */
const CAUTION_WITHIN = 20;

export const tenseOf = (date: string, today: string): DayTense =>
  date < today ? 'past' : date === today ? 'today' : 'future';

/**
 * A value against its target, or null where nothing is judged: no target, a day ahead, or today
 * short of it. A `floor` target (fiber's, an adequate intake) is a minimum: any amount over it
 * is good.
 */
export const judge = (
  value: number,
  target: number | null | undefined,
  tense: DayTense,
  { floor = false }: { floor?: boolean } = {},
): FoodStatus | null => {
  if (tense === 'future' || target == null || !(target > 0) || !Number.isFinite(value)) {
    return null;
  }
  const off = (value - target) / target;
  const direction = off >= 0 ? 'over' : 'under';
  // The level follows the whole percent the screen writes, so "10 %" never reads as caution.
  const percent = Math.round(Math.abs(off) * 100);
  if (floor && off >= 0) return { level: 'good', direction, percent };
  if (percent <= GOOD_WITHIN) return { level: 'good', direction, percent };
  if (tense === 'today' && off < 0) return null;
  return { level: percent <= CAUTION_WITHIN ? 'caution' : 'alert', direction, percent };
};

export type DayStatus = Record<NutrientKey, FoodStatus | null>;

const NONE: DayStatus = { kcal: null, proteinG: null, carbsG: null, fatG: null, fiberG: null };

/**
 * A day's totals against the phase: the calories, each macro, and fiber (a floor, 14 g per
 * 1,000 kcal of the target). `logged`: anything eaten that day — a past day with nothing in it
 * is unknown, so nothing on it is judged (today's zero is simply short, and not flagged).
 */
export const judgeDay = (
  totals: Totals,
  targets: Targets | null,
  tense: DayTense,
  logged: boolean,
): DayStatus => {
  if (!targets || (tense === 'past' && !logged)) return NONE;
  return {
    kcal: judge(totals.kcal, targets.kcal, tense),
    proteinG: judge(totals.proteinG, targets.proteinG, tense),
    carbsG: judge(totals.carbsG, targets.carbsG, tense),
    fatG: judge(totals.fatG, targets.fatG, tense),
    fiberG: judge(totals.fiberG, fiberGoal(targets.kcal), tense, { floor: true }),
  };
};

/**
 * The nutrients table's rows (the logged days' total against the goal for those days). While
 * today is one of those days the week is still being eaten, so, as on Today, only an excess is
 * flagged.
 */
export const judgeRows = (
  rows: readonly NutrientRow[],
  includesToday: boolean,
): Record<NutrientKey, FoodStatus | null> => {
  const out = { ...NONE };
  for (const row of rows) {
    out[row.key] = judge(row.total, row.goal, includesToday ? 'today' : 'past', {
      floor: row.key === 'fiberG',
    });
  }
  return out;
};

const WORDS: Record<FoodStatus['direction'], Record<'caution' | 'alert', TranslationKey>> = {
  over: { caution: 'diary.status.overCaution', alert: 'diary.status.overAlert' },
  under: { caution: 'diary.status.underCaution', alert: 'diary.status.underAlert' },
};

/**
 * A status in words ("On target", "A bit over", "Well under · 33%"): what every status colour is
 * paired with, so the colour never says it alone (`StatusTag`). The percent rides along only
 * when asked, and never on "On target".
 */
export const statusText = (
  t: TFunction,
  status: FoodStatus,
  { percent = false }: { percent?: boolean } = {},
): string => {
  if (status.level === 'good') return t('diary.status.good');
  const words = t(WORDS[status.direction][status.level]);
  return percent ? t('diary.status.percent', { status: words, n: status.percent }) : words;
};
