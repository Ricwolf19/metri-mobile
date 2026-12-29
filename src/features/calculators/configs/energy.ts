import type { Units } from '@/lib/storage';

import {
  ACTIVITY_METS,
  type ActivityLevel,
  type BmrFormula,
  type Goal,
  type Sex,
  KG_PER_LB,
  bmr,
  calorieDeficit,
  caloriesBurned,
  macroTargets,
  proteinTarget,
  tdee,
} from '../math';
import { PROTEIN_PER_KG_LEAN } from '../math/shared';
import {
  ACTIVITY_MET_OPTIONS,
  ACTIVITY_OPTIONS,
  C,
  GOAL_OPTIONS,
  HEIGHT_IN,
  SEX_OPTIONS,
  bodyWeightLb,
  num,
  str,
} from '../_shared';
import { weightIn } from '../measures';
import type { CalcConfig, FieldCondition } from '../types';

/** Protein per unit of lean mass, in the unit the lifter weighs in: 2.2 g/kg is 1.0 g/lb. */
const leanProteinRate = (unit: Units): number =>
  unit === 'lb' ? PROTEIN_PER_KG_LEAN * KG_PER_LB : PROTEIN_PER_KG_LEAN;

/** Katch-McArdle works from lean mass alone, so sex and age drop out. */
const KATCH_SKIPS: FieldCondition = {
  field: 'formula',
  values: ['mifflin', 'harris'],
  reasonKey: 'calc.hint.katchSkips',
};
/**
 * Where a cut and a bulk start, as a share of maintenance: 10 % under and over
 * it, the TDEE guide's starting point, never a fixed −500 / +300 kcal (on a light
 * lifter's budget −500 was a 20 % deficit). The rows are a starting point; the
 * weekly weigh-ins move it. metrifitness.com's config, 1:1.
 */
const PHASE_SHARE = 0.1;

export const tdeeConfig: CalcConfig = {
  id: 'tdee',
  fields: [
    {
      name: 'sex',
      kind: 'select',
      labelKey: 'calc.sex',
      default: 'male',
      options: SEX_OPTIONS,
      usedWhen: KATCH_SKIPS,
    },
    {
      name: 'age',
      kind: 'number',
      labelKey: 'calc.age',
      min: 10,
      max: 120,
      step: 1,
      default: 30,
      usedWhen: KATCH_SKIPS,
    },
    {
      name: 'height',
      kind: 'number',
      labelKey: 'calc.height',
      unit: 'cm',
      min: 90,
      max: 250,
      step: 1,
      default: 180,
      measure: HEIGHT_IN,
    },
    {
      name: 'weight',
      kind: 'number',
      labelKey: 'calc.weight',
      unit: 'kg',
      min: 25,
      max: 350,
      step: 0.5,
      default: 80,
      measure: bodyWeightLb(180),
    },
    {
      name: 'bodyFat',
      kind: 'number',
      labelKey: 'calc.bodyFat',
      unit: '%',
      min: 0,
      max: 70,
      step: 0.5,
      default: 18,
      // The web's hint: always read, with a one-tap switch to the formula that uses it.
      usedWhen: { field: 'formula', values: ['katch'] },
      hint: {
        key: 'calc.hint.bodyFatKatch',
        set: { field: 'formula', value: 'katch', labelKey: 'calc.hint.useKatch' },
      },
    },
    {
      name: 'activity',
      kind: 'select',
      labelKey: 'calc.activity',
      default: 'moderate',
      options: ACTIVITY_OPTIONS,
    },
    {
      name: 'formula',
      kind: 'select',
      labelKey: 'calc.formula',
      default: 'mifflin',
      options: [
        { value: 'mifflin', labelKey: 'calc.formula.mifflin' },
        { value: 'harris', labelKey: 'calc.formula.harris' },
        { value: 'katch', labelKey: 'calc.formula.katch' },
      ],
    },
  ],
  compute: (v, fmt) => {
    const b = bmr(str(v, 'formula') as BmrFormula, {
      sex: str(v, 'sex') as Sex,
      weightKg: num(v, 'weight'),
      heightCm: num(v, 'height'),
      age: num(v, 'age'),
      bodyFatPct: num(v, 'bodyFat'),
    });
    if (b <= 0) return null;
    const maintain = tdee(b, str(v, 'activity') as ActivityLevel);
    const cut = Math.round(maintain * (1 - PHASE_SHARE));
    const bulk = Math.round(maintain * (1 + PHASE_SHARE));
    return {
      primaryLabelKey: 'calc.result.tdee',
      primaryValue: fmt(maintain),
      primaryUnit: 'kcal',
      rows: [
        { labelKey: 'calc.result.bmr', value: `${fmt(b)} kcal` },
        { labelKey: 'calc.result.cut', value: `${fmt(cut)} kcal` },
        { labelKey: 'calc.result.bulk', value: `${fmt(bulk)} kcal` },
      ],
      chart: {
        kind: 'bars',
        max: bulk,
        bars: [
          { labelKey: 'calc.result.bmr', value: b, display: fmt(b), color: C.violet },
          { labelKey: 'calc.goal.cut', value: cut, display: fmt(cut), color: C.amber },
          {
            labelKey: 'calc.goal.maintain',
            value: maintain,
            display: fmt(maintain),
            color: C.green,
            highlight: true,
          },
          { labelKey: 'calc.goal.bulk', value: bulk, display: fmt(bulk), color: C.blue },
        ],
      },
    };
  },
};

export const macrosConfig: CalcConfig = {
  id: 'macros',
  fields: [
    {
      name: 'calories',
      kind: 'number',
      labelKey: 'calc.calories',
      unit: 'kcal',
      min: 800,
      max: 6000,
      step: 10,
      default: 2500,
      hint: {
        key: 'calc.hint.caloriesTdee',
        route: { id: 'tdee', labelKey: 'calc.hint.caloriesTdeeLink' },
      },
    },
    {
      name: 'weight',
      kind: 'number',
      labelKey: 'calc.weight',
      unit: 'kg',
      min: 25,
      max: 350,
      step: 0.5,
      default: 80,
      measure: bodyWeightLb(180),
    },
    {
      name: 'goal',
      kind: 'select',
      labelKey: 'calc.goalLabel',
      default: 'maintain',
      options: GOAL_OPTIONS,
    },
    // Optional: 0 = unknown, and protein scales to bodyweight instead of lean mass.
    {
      name: 'bodyFat',
      kind: 'number',
      labelKey: 'calc.bodyFatOptional',
      unit: '%',
      min: 0,
      // The model reads body fat as unknown at 60 (`bodyFatPct < 60`), so the last
      // step stays under it, or the slider's end silently flipped protein back to bodyweight.
      max: 59.5,
      step: 0.5,
      default: 0,
    },
  ],
  compute: (v, fmt, { body }) => {
    const cals = num(v, 'calories');
    if (cals <= 0) return null;
    const t = macroTargets({
      kcal: cals,
      weightKg: num(v, 'weight'),
      bodyFatPct: num(v, 'bodyFat') || null,
      phase: str(v, 'goal') as Goal,
    });
    const m = { protein: t.proteinG, carbs: t.carbsG, fat: t.fatG };
    return {
      primaryLabelKey: 'calc.calories',
      primaryValue: fmt(cals),
      primaryUnit: 'kcal',
      // What the split rests on, as the web says it: protein from lean mass, or no carbs left.
      noteKey: t.carbsExhausted
        ? 'calc.macrosCarbsExhausted'
        : t.basis === 'lean'
          ? 'calc.macrosLeanBasis'
          : undefined,
      noteVars:
        t.basis === 'lean'
          ? { rate: fmt(leanProteinRate(body), { decimals: 1 }), unit: body }
          : undefined,
      rows: [
        { labelKey: 'calc.result.protein', value: `${fmt(m.protein)} g` },
        { labelKey: 'calc.result.carbs', value: `${fmt(m.carbs)} g` },
        { labelKey: 'calc.result.fat', value: `${fmt(m.fat)} g` },
      ],
      chart: {
        kind: 'split',
        segments: [
          { labelKey: 'calc.result.protein', value: m.protein * 4, color: C.green },
          { labelKey: 'calc.result.carbs', value: m.carbs * 4, color: C.blue },
          { labelKey: 'calc.result.fat', value: m.fat * 9, color: C.amber },
        ],
      },
    };
  },
};

export const deficit: CalcConfig = {
  id: 'deficit',
  fields: [
    {
      name: 'current',
      kind: 'number',
      labelKey: 'calc.currentWeight',
      unit: 'kg',
      min: 25,
      max: 350,
      step: 0.5,
      default: 90,
      measure: bodyWeightLb(200),
    },
    {
      name: 'goal',
      kind: 'number',
      labelKey: 'calc.goalWeight',
      unit: 'kg',
      min: 25,
      max: 350,
      step: 0.5,
      default: 80,
      measure: bodyWeightLb(180),
    },
    {
      name: 'rate',
      kind: 'number',
      labelKey: 'calc.weeklyRate',
      unit: 'kg',
      min: 0.1,
      max: 1.5,
      step: 0.1,
      default: 0.5,
      // A week's change in pounds goes by the quarter: 0.5, 1, 1.5 lb a week.
      measure: { of: 'bodyWeight', imperial: { min: 0.25, max: 3.25, step: 0.25, default: 1 } },
    },
  ],
  compute: (v, fmt, { body: unit }) => {
    const r = calorieDeficit(num(v, 'current'), num(v, 'goal'), num(v, 'rate'));
    if (r.toChange <= 0) return null;
    // What is left is the two weights' difference in their own unit: read from the
    // maths' kg tenth, 200 → 180 lb was 9.1 kg, written as 20.1 lb.
    const toChange = weightIn(Math.abs(num(v, 'current') - num(v, 'goal')), unit);
    return {
      primaryLabelKey:
        r.direction === 'lose' ? 'calc.result.dailyDeficit' : 'calc.result.dailySurplus',
      primaryValue: fmt(r.dailyKcal),
      primaryUnit: 'kcal',
      noteKey: r.tooFast
        ? 'calc.deficit.fast'
        : r.direction === 'lose'
          ? 'calc.deficit.lose'
          : 'calc.deficit.gain',
      rows: [
        {
          labelKey: r.direction === 'lose' ? 'calc.result.toLose' : 'calc.result.toGain',
          value: `${fmt(toChange)} ${unit}`,
        },
        { labelKey: 'calc.result.weeksToGoal', value: fmt(r.weeks) },
        { labelKey: 'calc.result.monthsToGoal', value: fmt(r.months) },
      ],
    };
  },
};

export const protein: CalcConfig = {
  id: 'protein',
  fields: [
    {
      name: 'weight',
      kind: 'number',
      labelKey: 'calc.weight',
      unit: 'kg',
      min: 25,
      max: 350,
      step: 0.5,
      default: 80,
      measure: bodyWeightLb(180),
    },
    {
      name: 'goal',
      kind: 'select',
      labelKey: 'calc.goalLabel',
      default: 'maintain',
      options: GOAL_OPTIONS,
    },
  ],
  compute: (v, fmt) => {
    const r = proteinTarget(num(v, 'weight'), str(v, 'goal') as Goal);
    if (r.grams <= 0) return null;
    return {
      primaryLabelKey: 'calc.result.protein',
      primaryValue: fmt(r.grams),
      primaryUnit: 'g',
      rows: [
        { labelKey: 'calc.result.proteinKcal', value: `${fmt(r.kcal)} kcal` },
        { labelKey: 'calc.result.perMeal', value: `${fmt(r.perMeal)} g` },
      ],
    };
  },
};

export const calsburned: CalcConfig = {
  id: 'calsburned',
  fields: [
    {
      name: 'activity',
      kind: 'select',
      labelKey: 'calc.activity',
      default: 'running',
      options: ACTIVITY_MET_OPTIONS,
    },
    {
      name: 'weight',
      kind: 'number',
      labelKey: 'calc.weight',
      unit: 'kg',
      min: 25,
      max: 350,
      step: 0.5,
      default: 80,
      measure: bodyWeightLb(180),
    },
    {
      name: 'minutes',
      kind: 'number',
      labelKey: 'calc.minutes',
      unit: 'min',
      min: 1,
      max: 480,
      step: 1,
      default: 30,
    },
  ],
  compute: (v, fmt) => {
    const met = ACTIVITY_METS[str(v, 'activity')] ?? 0;
    const r = caloriesBurned(met, num(v, 'weight'), num(v, 'minutes'));
    if (r.total <= 0) return null;
    return {
      primaryLabelKey: 'calc.result.caloriesBurned',
      primaryValue: fmt(r.total),
      primaryUnit: 'kcal',
      rows: [{ labelKey: 'calc.result.perHour', value: `${fmt(r.perHour)} kcal` }],
    };
  },
};
