import type { TranslationKey } from '@/i18n/en';
import type { NumberOptions } from '@/lib/number-format';
import type { Units } from '@/lib/storage';

import type { CalcUnits, Measure } from './measures';

/**
 * Every calculator the app has: all eighteen of metrifitness.com's, by its own ids
 * (its `CALC_IDS`), so `scripts/sync-docs.ts` turns every guide's link to a web
 * calculator into the in-app one.
 */
export const CALC_IDS = [
  'onerm',
  'tdee',
  'macros',
  'bodyfat',
  'bmi',
  'ffmi',
  'water',
  'plates',
  'idealweight',
  'deficit',
  'protein',
  'leanmass',
  'heartrate',
  'whtr',
  'wilks',
  'calsburned',
  'lbkg',
  'units',
] as const;

export type CalcId = (typeof CALC_IDS)[number];

const IDS: readonly string[] = CALC_IDS;

export const isCalcId = (value: unknown): value is CalcId =>
  typeof value === 'string' && IDS.includes(value);

/** `labelVars` fill the label's slots; numbers there are written in the lifter's style. */
export type SelectOption = {
  value: string;
  labelKey: TranslationKey;
  labelVars?: Record<string, number>;
};

/** A field that only feeds the result while a sibling select holds one of
 * `values` (body fat in TDEE is Katch-McArdle only). Otherwise it renders
 * disabled, with `reasonKey` saying why. Mirrors metrifitness.com's calculators. */
export type FieldCondition = {
  field: string;
  values: string[];
  reasonKey?: TranslationKey;
};

/** One line under a field (metrifitness.com's `hint`): what the value means, the calculator that
 * finds it (`route`), or a one-tap change to a sibling field (`set`, shown while it differs). */
type FieldHint = {
  key: TranslationKey;
  route?: { id: CalcId; labelKey: TranslationKey };
  set?: { field: string; value: string; labelKey: TranslationKey };
};

/** Where a number field's slider runs, how far one step moves it, where it opens. */
export type Scale = {
  min: number;
  max: number;
  step?: number;
  default: number;
  /** Common values offered as one-tap chips under the slider. */
  presets?: number[];
};

/**
 * A number field always has a range: `RangeField` draws its slider over it. Its
 * own scale is metrifitness.com's, in kg or cm for a measure. A `measure` (a body
 * weight, a length, a load on the bar) is shown in the unit the lifter's setting
 * names (`measures.ts`) and read by the maths in kg or cm; `imperial` is its
 * scale in lb or inches — a range that makes sense there, never the metric
 * numbers relabelled.
 */
export type NumberField = Scale & {
  name: string;
  kind: 'number';
  labelKey: TranslationKey;
  /** Written after the value; a measure's is its metric one. */
  unit?: string;
  hint?: FieldHint;
  measure?: FieldMeasure;
};

export type FieldMeasure = { of: Measure; imperial: Scale };

export type CalcField = (
  | NumberField
  | {
      name: string;
      kind: 'select';
      labelKey: TranslationKey;
      options: SelectOption[];
      default: string;
      /** Its options are kg and lb: until the lifter picks one it reads the gym's
       * unit (`CalcUnits.equipment`), so it follows a switch made meanwhile. */
      gymUnit?: true;
    }
) & { usedWhen?: FieldCondition };

/** Whether `field` feeds the result for these values (see `FieldCondition`). */
export const fieldInUse = (field: { usedWhen?: FieldCondition }, values: CalcValues): boolean =>
  !field.usedWhen || field.usedWhen.values.includes(String(values[field.usedWhen.field]));

type ResultRow = {
  label?: string;
  labelKey?: TranslationKey;
  value: string;
};

/** Visual for the result panel (see CalcChart). */
export type CalcChart =
  | {
      kind: 'scale';
      value: number;
      min: number;
      max: number;
      segments: { upto: number; color: string; labelKey: TranslationKey }[];
    }
  | {
      kind: 'split';
      segments: { labelKey: TranslationKey; value: number; color: string }[];
    }
  | {
      kind: 'bars';
      max: number;
      bars: {
        labelKey?: TranslationKey;
        label?: string;
        value: number;
        display: string;
        color: string;
        highlight?: boolean;
      }[];
    }
  | {
      kind: 'ring';
      value: number;
      goal: number;
      centerValue: string;
      centerUnit?: string;
      color: string;
    }
  | {
      kind: 'barbell';
      plates: { plate: number; count: number }[];
      /** The rack's unit: a 25 lb plate is not painted as a 25 kg one. */
      unit: Units;
    };

type CalcResult = {
  primaryLabelKey: TranslationKey;
  primaryValue: string;
  primaryUnit?: string;
  rows?: ResultRow[];
  noteKey?: TranslationKey;
  /** What the note names: a number is written in the lifter's style by `t`; a string (a
   * rate `fmt` wrote to a fixed precision, a unit) goes in as it is. */
  noteVars?: Record<string, string | number>;
  chart?: CalcChart;
} | null;

export type CalcValues = Record<string, number | string>;

/** How a result writes its numbers: the lifter's style (`calcFormat`). */
export type CalcFormat = (n: number, options?: NumberOptions) => string;

export type CalcConfig = {
  id: CalcId;
  fields: CalcField[];
  /** `v` is in kg and cm whatever the lifter's units (`valuesIn`); `units` says
   * which unit a weight in the result is written in. */
  compute: (v: CalcValues, fmt: CalcFormat, units: CalcUnits) => CalcResult;
};
