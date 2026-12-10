import type { Meal } from '@/db/schema';
import type {
  CardGauge,
  DayCardModel,
  FoodWeekCardModel,
  SessionFormat,
} from '@/components/ui/share/card-model';
import { PANEL_FIT } from '@/components/ui/share/card-sizes';
import type { TFunction } from '@/i18n';
import { numberText, type NumberStyle } from '@/lib/number-format';

import { macroColor, mealColor, waterColor, type Macro } from '../colors';
import { MEALS, progress, type Totals } from '../diary';
import { macroSplit, percentages, type Targets, type WeekReport } from '../reports';
import { litres } from '../water';

/**
 * What the food cards say (owner's call, 2026-12-03: "what I ate today", made
 * to post): the day — its calories against the phase, the macros and water in
 * their series colours, the meals with their calories — and the week it sits
 * in, the reports' numbers. Plain data, read from what the tab already shows,
 * so the card and the screen read the same. No red, no "failed": over or under
 * is said in words, as everywhere on food.
 */

const MACROS: {
  macro: Macro;
  key: 'proteinG' | 'carbsG' | 'fatG';
  label: 'goal.protein' | 'goal.carbs' | 'goal.fat';
}[] = [
  { macro: 'protein', key: 'proteinG', label: 'goal.protein' },
  { macro: 'carbs', key: 'carbsG', label: 'goal.carbs' },
  { macro: 'fat', key: 'fatG', label: 'goal.fat' },
];

const MEAL_KEY: Record<Meal, `diary.meal.${Meal}`> = {
  breakfast: 'diary.meal.breakfast',
  lunch: 'diary.meal.lunch',
  dinner: 'diary.meal.dinner',
  snack: 'diary.meal.snack',
  other: 'diary.meal.other',
};

/** What a day of food is shared from: the tab's own reads. */
export type DayShareData = {
  totals: Totals;
  /** Calories per meal, the day's entries summed (`byMeal`). */
  mealKcal: Record<Meal, number>;
  targets: Targets | null;
  /** Null while the day's water is unknown (`day-marks.ts`): the card leaves it out rather than
   * show a wrong 0. */
  water: { ml: number; targetMl: number } | null;
  /** "Thursday · 3 Dec", the reports' long day label. */
  dayTitle: string;
  /** Today, a day gone by, or a day ahead: planned, not eaten. */
  when: 'today' | 'past' | 'planned';
};

const grams = (g: number, style: NumberStyle) => `${numberText(Math.round(g), style)} g`;

/** Protein, carbs and fat: each against its target, or as its share of the energy without one. */
const macroGauges = (
  totals: Pick<Totals, 'proteinG' | 'carbsG' | 'fatG'>,
  targets: Targets | null,
  t: TFunction,
  style: NumberStyle,
): CardGauge[] => {
  const split = macroSplit(totals);
  return MACROS.map((m, i) => ({
    label: t(m.label),
    value: grams(totals[m.key], style),
    target: targets
      ? t('nutritionShare.gramsOf', { n: Math.round(targets[m.key]) })
      : t('nutritionShare.energyShare', { n: split[i] }),
    share: targets ? progress(totals[m.key], targets[m.key]) : split[i] / 100,
    color: macroColor(m.macro),
  }));
};

export const dayShareModel = (
  data: DayShareData & { format: SessionFormat; t: TFunction; style: NumberStyle },
): DayCardModel => {
  const { totals, targets, water, t, style, format } = data;
  const kcal = Math.round(totals.kcal);
  const left = targets ? Math.round(targets.kcal - totals.kcal) : null;
  const eaten = MEALS.filter((m) => data.mealKcal[m] > 0);
  const shares = percentages(eaten.map((m) => data.mealKcal[m]));
  return {
    look: 'day',
    eyebrow: t(
      data.when === 'today'
        ? 'nutritionShare.eyebrowToday'
        : data.when === 'planned'
          ? 'nutritionShare.eyebrowPlanned'
          : 'nutritionShare.eyebrowDay',
    ),
    title: data.dayTitle,
    footer: t('share.footer'),
    hero: {
      label: t('nutritionShare.calories'),
      value: numberText(kcal, style),
      unit: t('diary.kcal'),
      note:
        targets && left != null
          ? `${t('diary.ofKcal', { n: Math.round(targets.kcal) })} · ${
              left >= 0 ? t('diary.left', { n: left }) : t('diary.over', { n: -left })
            }`
          : undefined,
    },
    energy: targets ? progress(totals.kcal, targets.kcal) : undefined,
    gauges: [
      ...macroGauges(totals, targets, t, style),
      ...(water
        ? [
            {
              label: t('water.title'),
              value: `${numberText(litres(water.ml), style)} L`,
              target: t('water.ofTarget', { n: litres(water.targetMl) }),
              share: progress(water.ml, water.targetMl),
              color: waterColor(),
            },
          ]
        : []),
    ],
    mealsLabel: t('nutritionShare.meals'),
    meals: eaten.slice(0, PANEL_FIT[format].meals).map((m, i) => ({
      label: t(MEAL_KEY[m]),
      value: `${numberText(Math.round(data.mealKcal[m]), style)} kcal`,
      target: t('nutritionShare.percent', { n: shares[i] }),
      share: shares[i] / 100,
      color: mealColor(m),
    })),
  };
};

/** What a week of food is shared from: the reports' week and its day labels. */
export type WeekShareData = {
  report: WeekReport;
  targets: Targets | null;
  /** Under each bar, Monday first ("M 30"): the reports' short labels. */
  dayLabels: string[];
  /** "Week of 30 Nov". */
  weekTitle: string;
};

/** Whether the week has anything to post: a week planned ahead has nothing eaten yet. */
export const weekShareable = (report: WeekReport): boolean => report.daysLogged > 0;

export const foodWeekShareModel = (
  data: WeekShareData & { format: SessionFormat; t: TFunction; style: NumberStyle },
): FoodWeekCardModel => {
  const { report, targets, t, style } = data;
  const avg = report.average;
  // The tallest bar, or the goal when it stands higher: the goal's line stays on the plot.
  const top = Math.max(
    1,
    targets?.kcal ?? 0,
    ...report.days.map((d) => (d.logged ? d.totals.kcal : 0)),
  );
  return {
    look: 'foodWeek',
    eyebrow: t('nutritionShare.eyebrowWeek'),
    title: data.weekTitle,
    // The days left out are said, as the reports say them.
    subtitle: report.daysUnknown
      ? t('nutritionShare.daysUnknown', { n: report.daysLogged, unknown: report.daysUnknown })
      : t('reports.daysLogged', { n: report.daysLogged }),
    footer: t('share.footer'),
    hero: {
      label: t('nutritionShare.dailyAverage'),
      value: avg ? numberText(Math.round(avg.kcal), style) : '—',
      unit: t('diary.kcal'),
      note: targets ? t('nutritionShare.goal', { n: Math.round(targets.kcal) }) : undefined,
    },
    days: report.days.map((d, i) => ({
      label: data.dayLabels[i] ?? '',
      share: d.logged ? d.totals.kcal / top : null,
    })),
    goal: targets ? targets.kcal / top : undefined,
    gauges: avg ? macroGauges(avg, targets, t, style) : [],
  };
};
