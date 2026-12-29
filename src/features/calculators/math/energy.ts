import {
  ACTIVITY_MULTIPLIERS,
  type ActivityLevel,
  type BmrFormula,
  FAT_FLOOR_PER_KG,
  FAT_PER_KG,
  type Goal,
  type MacroPhase,
  PROTEIN_PER_KG,
  PROTEIN_PER_KG_LEAN,
  type Sex,
  round,
} from './shared';

export const bmr = (
  formula: BmrFormula,
  {
    sex,
    weightKg,
    heightCm,
    age,
    bodyFatPct,
  }: {
    sex: Sex;
    weightKg: number;
    heightCm: number;
    age: number;
    bodyFatPct?: number;
  },
): number => {
  if (formula === 'mifflin') {
    return round(10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161), 0);
  }
  if (formula === 'katch') {
    const lbm = weightKg * (1 - (bodyFatPct ?? 0) / 100);
    return round(370 + 21.6 * lbm, 0);
  }
  return sex === 'male'
    ? round(88.362 + 13.397 * weightKg + 4.799 * heightCm - 5.677 * age, 0)
    : round(447.593 + 9.247 * weightKg + 3.098 * heightCm - 4.33 * age, 0);
};

export const tdee = (bmrValue: number, activity: ActivityLevel): number =>
  round(bmrValue * ACTIVITY_MULTIPLIERS[activity], 0);

export type MacroTargets = {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  /** What protein was scaled to — the UI says so, and offers the better basis. */
  basis: 'lean' | 'bodyweight';
  /** Protein + fat alone already exceed the calories; carbs hit zero. */
  carbsExhausted: boolean;
};

/**
 * THE macro model — the macros calculator and the nutrition phase both run it.
 *
 * Grams per kilo, not percentages: protein and fat are set by the body they
 * serve and then held fixed; carbs take whatever energy is left, which is also
 * why a later calorie adjustment moves carbs only.
 */
export const macroTargets = ({
  kcal,
  weightKg,
  bodyFatPct,
  phase,
}: {
  kcal: number;
  weightKg: number;
  bodyFatPct?: number | null;
  phase: MacroPhase;
}): MacroTargets => {
  const knowsLean = bodyFatPct != null && bodyFatPct > 0 && bodyFatPct < 60;
  const proteinG = round(
    knowsLean
      ? PROTEIN_PER_KG_LEAN * weightKg * (1 - bodyFatPct / 100)
      : PROTEIN_PER_KG[phase] * weightKg,
    0,
  );
  // Fat per kilo of LEAN mass when body fat is known, as protein is (the
  // course's rule: 0.5–0.7 g/kg lean cutting, 100 kg at 20 % → 56 g, not 70),
  // never under the floor per kilo of bodyweight.
  const fatBasisKg = knowsLean ? weightKg * (1 - bodyFatPct / 100) : weightKg;
  const fatG = round(Math.max(FAT_FLOOR_PER_KG * weightKg, FAT_PER_KG[phase] * fatBasisKg), 0);
  const left = kcal - proteinG * 4 - fatG * 9;
  return {
    kcal,
    proteinG,
    fatG,
    carbsG: Math.max(0, round(left / 4, 0)),
    basis: knowsLean ? 'lean' : 'bodyweight',
    carbsExhausted: left < 0,
  };
};

const KCAL_PER_KG = 7700;

/** The most body weight a week, in %, a cut can lose before it risks muscle. */
const MAX_WEEKLY_LOSS_PCT = 1;

export const calorieDeficit = (
  currentWeightKg: number,
  goalWeightKg: number,
  weeklyRateKg: number,
) => {
  const diff = currentWeightKg - goalWeightKg;
  const toChange = Math.abs(diff);
  const rate = weeklyRateKg > 0 ? weeklyRateKg : 0.5;
  const weeks = toChange / rate;
  const dailyKcal = (rate * KCAL_PER_KG) / 7;
  // Rounded: held in kg, 1.5 lb a week at 150 lb comes out a hair over 1 %.
  const weeklyPct = round((rate / currentWeightKg) * 100, 2);
  return {
    direction: diff >= 0 ? ('lose' as const) : ('gain' as const),
    toChange: round(toChange),
    dailyKcal: round(dailyKcal, 0),
    weeks: round(weeks),
    months: round(weeks / 4.345),
    tooFast: diff > 0 && weeklyPct > MAX_WEEKLY_LOSS_PCT,
  };
};

export const proteinTarget = (weightKg: number, goal: Goal) => {
  const grams = round(PROTEIN_PER_KG[goal] * weightKg, 0);
  return {
    grams,
    kcal: grams * 4,
    perMeal: round(grams / 4, 0),
  };
};

export const ACTIVITY_METS: Record<string, number> = {
  walking: 3.5,
  running: 9.8,
  cycling: 7.5,
  swimming: 8.3,
  weightlifting: 6.0,
  hiit: 8.0,
  yoga: 2.8,
  soccer: 7.0,
};

export const caloriesBurned = (met: number, weightKg: number, minutes: number) => {
  const perMin = (met * 3.5 * weightKg) / 200;
  return {
    total: round(perMin * minutes, 0),
    perHour: round(perMin * 60, 0),
  };
};
