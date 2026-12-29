import type { TranslationKey } from '@/i18n/en';
import { numberText, type NumberStyle } from '@/lib/number-format';

import type { FfmiBand } from './math';
import type { CalcFormat, CalcValues, FieldMeasure, SelectOption } from './types';

/**
 * A result's numbers in the lifter's style, three decimals at most — the
 * rounding `toLocaleString('en-US')` gave them, which wrote US style even in
 * Spanish.
 */
export const calcFormat =
  (style: NumberStyle): CalcFormat =>
  (n, options) =>
    numberText(n, style, { maxDecimals: 3, ...options });
export const num = (v: CalcValues, k: string) => Number(v[k]) || 0;
export const str = (v: CalcValues, k: string) => String(v[k] ?? '');

/*
 * The lb and inch scales of the body's measures: the span of metrifitness.com's kg and
 * cm fields on numbers that read in that unit — whole pounds, half inches, a
 * tape's quarter inch — never the metric numbers relabelled.
 */

/** A body weight in whole pounds, over the kg fields' 25–350. */
export const bodyWeightLb = (lb: number): FieldMeasure => ({
  of: 'bodyWeight',
  imperial: { min: 55, max: 770, step: 1, default: lb },
});

/** A height by the half inch, over the cm fields' 90–250. */
export const HEIGHT_IN: FieldMeasure = {
  of: 'length',
  imperial: { min: 35, max: 98.5, step: 0.5, default: 71 },
};

/** A tape by the quarter inch, the mark a tape carries. */
const tapeIn = (min: number, max: number, inches: number): FieldMeasure => ({
  of: 'length',
  imperial: { min, max, step: 0.25, default: inches },
});

/** The neck over the cm field's 20–80; the waist and hips over 40–200. */
export const NECK_IN = tapeIn(8, 31.5, 15);
export const girthIn = (inches: number) => tapeIn(16, 79, inches);

export const SEX_OPTIONS: SelectOption[] = [
  { value: 'male', labelKey: 'calc.male' },
  { value: 'female', labelKey: 'calc.female' },
];

export const ACTIVITY_OPTIONS: SelectOption[] = [
  { value: 'sedentary', labelKey: 'activity.sedentary' },
  { value: 'light', labelKey: 'activity.light' },
  { value: 'moderate', labelKey: 'activity.moderate' },
  { value: 'active', labelKey: 'activity.active' },
  { value: 'very_active', labelKey: 'activity.very_active' },
];

export const GOAL_OPTIONS: SelectOption[] = [
  { value: 'cut', labelKey: 'calc.goal.cut' },
  { value: 'maintain', labelKey: 'calc.goal.maintain' },
  { value: 'bulk', labelKey: 'calc.goal.bulk' },
];

export const BMI_NOTE: Record<string, TranslationKey> = {
  underweight: 'calc.bmi.underweight',
  normal: 'calc.bmi.normal',
  overweight: 'calc.bmi.overweight',
  obese: 'calc.bmi.obese',
};

export const BF_NOTE: Record<string, TranslationKey> = {
  essential: 'calc.bf.essential',
  athlete: 'calc.bf.athlete',
  fitness: 'calc.bf.fitness',
  average: 'calc.bf.average',
  high: 'calc.bf.high',
};

export const FFMI_NOTE: Record<FfmiBand, TranslationKey> = {
  below: 'calc.ffmi.below',
  average: 'calc.ffmi.average',
  aboveAverage: 'calc.ffmi.aboveAverage',
  excellent: 'calc.ffmi.excellent',
  superior: 'calc.ffmi.superior',
  suspicious: 'calc.ffmi.suspicious',
  rare: 'calc.ffmi.rare',
};

export const WHTR_NOTE: Record<string, TranslationKey> = {
  low: 'calc.whtr.low',
  healthy: 'calc.whtr.healthy',
  increased: 'calc.whtr.increased',
  high: 'calc.whtr.high',
};

export const HR_ZONE_LABELS: Record<string, TranslationKey> = {
  z1: 'calc.hr.z1',
  z2: 'calc.hr.z2',
  z3: 'calc.hr.z3',
  z4: 'calc.hr.z4',
  z5: 'calc.hr.z5',
};

export const ACTIVITY_MET_OPTIONS: SelectOption[] = [
  { value: 'walking', labelKey: 'calc.met.walking' },
  { value: 'running', labelKey: 'calc.met.running' },
  { value: 'cycling', labelKey: 'calc.met.cycling' },
  { value: 'swimming', labelKey: 'calc.met.swimming' },
  { value: 'weightlifting', labelKey: 'calc.met.weightlifting' },
  { value: 'hiit', labelKey: 'calc.met.hiit' },
  { value: 'yoga', labelKey: 'calc.met.yoga' },
  { value: 'soccer', labelKey: 'calc.met.soccer' },
];

export const C = {
  blue: '#38bdf8',
  green: '#22c55e',
  lime: '#84cc16',
  yellow: '#eab308',
  orange: '#f97316',
  amber: '#f59e0b',
  red: '#ef4444',
  violet: '#8b5cf6',
};
