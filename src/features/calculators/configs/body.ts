import {
  type Sex,
  FFMI_RANGES,
  bmi,
  bmiCategory,
  bodyFatCategory,
  bodyFatNavy,
  ffmi,
  ffmiBand,
  healthyWeightRange,
  idealWeight,
  leanMass,
  waistToHeight,
  whtrBand,
} from '../math';
import {
  BF_NOTE,
  BMI_NOTE,
  C,
  FFMI_NOTE,
  HEIGHT_IN,
  NECK_IN,
  SEX_OPTIONS,
  WHTR_NOTE,
  bodyWeightLb,
  num,
  str,
  girthIn,
} from '../_shared';
import { weightIn } from '../measures';
import type { CalcConfig } from '../types';
import type { TranslationKey } from '@/i18n/en';

export const bodyfat: CalcConfig = {
  id: 'bodyfat',
  fields: [
    { name: 'sex', kind: 'select', labelKey: 'calc.sex', default: 'male', options: SEX_OPTIONS },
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
      name: 'neck',
      kind: 'number',
      labelKey: 'calc.neck',
      unit: 'cm',
      min: 20,
      max: 80,
      step: 0.1,
      default: 38,
      measure: NECK_IN,
    },
    {
      name: 'waist',
      kind: 'number',
      labelKey: 'calc.waist',
      unit: 'cm',
      min: 40,
      max: 200,
      step: 0.1,
      default: 85,
      measure: girthIn(33.5),
    },
    {
      name: 'hip',
      kind: 'number',
      labelKey: 'calc.hip',
      unit: 'cm',
      min: 40,
      max: 200,
      step: 0.1,
      default: 95,
      measure: girthIn(37.5),
      // The men's Navy formula has no hip term.
      usedWhen: { field: 'sex', values: ['female'], reasonKey: 'calc.hint.hipFemaleOnly' },
    },
  ],
  compute: (v, fmt) => {
    const sex = str(v, 'sex') as Sex;
    const bf = bodyFatNavy({
      sex,
      heightCm: num(v, 'height'),
      neckCm: num(v, 'neck'),
      waistCm: num(v, 'waist'),
      hipCm: num(v, 'hip'),
    });
    if (bf <= 0) return null;
    const bfSegments =
      sex === 'male'
        ? [
            { upto: 6, color: C.blue, labelKey: 'calc.bf.essential' as TranslationKey },
            { upto: 14, color: C.green, labelKey: 'calc.bf.athlete' as TranslationKey },
            { upto: 18, color: C.lime, labelKey: 'calc.bf.fitness' as TranslationKey },
            { upto: 25, color: C.yellow, labelKey: 'calc.bf.average' as TranslationKey },
            { upto: 42, color: C.red, labelKey: 'calc.bf.high' as TranslationKey },
          ]
        : [
            { upto: 14, color: C.blue, labelKey: 'calc.bf.essential' as TranslationKey },
            { upto: 21, color: C.green, labelKey: 'calc.bf.athlete' as TranslationKey },
            { upto: 25, color: C.lime, labelKey: 'calc.bf.fitness' as TranslationKey },
            { upto: 32, color: C.yellow, labelKey: 'calc.bf.average' as TranslationKey },
            { upto: 48, color: C.red, labelKey: 'calc.bf.high' as TranslationKey },
          ];
    return {
      primaryLabelKey: 'calc.result.bodyFat',
      primaryValue: fmt(bf),
      primaryUnit: '%',
      noteKey: BF_NOTE[bodyFatCategory(bf, sex)],
      chart: {
        kind: 'scale',
        value: bf,
        min: sex === 'male' ? 3 : 8,
        max: sex === 'male' ? 42 : 48,
        segments: bfSegments,
      },
    };
  },
};

export const bmiConfig: CalcConfig = {
  id: 'bmi',
  fields: [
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
  ],
  compute: (v, fmt, { body: unit }) => {
    const value = bmi(num(v, 'weight'), num(v, 'height'));
    if (value <= 0) return null;
    const range = healthyWeightRange(num(v, 'height'));
    const [min, max] = [weightIn(range.min, unit), weightIn(range.max, unit)];
    return {
      primaryLabelKey: 'calc.result.bmi',
      primaryValue: fmt(value),
      noteKey: BMI_NOTE[bmiCategory(value)],
      rows: [{ labelKey: 'calc.result.healthyRange', value: `${fmt(min)}–${fmt(max)} ${unit}` }],
      chart: {
        kind: 'scale',
        value,
        min: 15,
        max: 40,
        segments: [
          { upto: 18.5, color: C.blue, labelKey: 'calc.bmi.underweight' },
          { upto: 25, color: C.green, labelKey: 'calc.bmi.normal' },
          { upto: 30, color: C.yellow, labelKey: 'calc.bmi.overweight' },
          { upto: 40, color: C.red, labelKey: 'calc.bmi.obese' },
        ],
      },
    };
  },
};

/** The FFMI scale's colours, from the lowest range up. */
const FFMI_COLORS = [C.red, C.orange, C.yellow, C.lime, C.green, C.violet];

export const ffmiConfig: CalcConfig = {
  id: 'ffmi',
  fields: [
    {
      name: 'sex',
      kind: 'select',
      labelKey: 'calc.sex',
      default: 'male',
      options: SEX_OPTIONS,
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
      name: 'bodyFat',
      kind: 'number',
      labelKey: 'calc.bodyFat',
      unit: '%',
      min: 1,
      max: 60,
      step: 0.5,
      default: 15,
    },
  ],
  compute: (v, fmt) => {
    const r = ffmi({
      weightKg: num(v, 'weight'),
      heightCm: num(v, 'height'),
      bodyFatPct: num(v, 'bodyFat'),
    });
    // A run kept before the field existed holds no sex: it was read as a man's.
    const sex: Sex = v.sex === 'female' ? 'female' : 'male';
    const women = sex === 'female';
    const index = women ? r.raw : r.normalized;
    if (index <= 0) return null;
    const [min, max] = women ? [13, 28] : [16, 30];
    return {
      primaryLabelKey: women ? 'calc.result.ffmiRaw' : 'calc.result.ffmi',
      primaryValue: fmt(index),
      noteKey: FFMI_NOTE[ffmiBand(index, sex)],
      rows: [
        women
          ? { labelKey: 'calc.result.ffmi', value: fmt(r.normalized) }
          : { labelKey: 'calc.result.ffmiRaw', value: fmt(r.raw) },
      ],
      chart: {
        kind: 'scale',
        value: index,
        min,
        max,
        segments: FFMI_RANGES[sex].map(({ band, upto }, i) => ({
          upto: Math.min(upto, max),
          color: FFMI_COLORS[i],
          labelKey: FFMI_NOTE[band],
        })),
      },
    };
  },
};

export const idealweight: CalcConfig = {
  id: 'idealweight',
  fields: [
    { name: 'sex', kind: 'select', labelKey: 'calc.sex', default: 'male', options: SEX_OPTIONS },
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
  ],
  compute: (v, fmt, { body: unit }) => {
    const sex = str(v, 'sex') as Sex;
    const heightCm = num(v, 'height');
    const iw = idealWeight(sex, heightCm);
    if (iw.devine <= 0) return null;
    const range = healthyWeightRange(heightCm);
    const devine = weightIn(iw.devine, unit);
    const robinson = weightIn(iw.robinson, unit);
    const [min, max] = [weightIn(range.min, unit), weightIn(range.max, unit)];
    return {
      primaryLabelKey: 'calc.result.idealWeight',
      primaryValue: fmt(devine),
      primaryUnit: unit,
      rows: [
        { labelKey: 'calc.result.robinson', value: `${fmt(robinson)} ${unit}` },
        { labelKey: 'calc.result.healthyRange', value: `${fmt(min)}–${fmt(max)} ${unit}` },
      ],
      chart: {
        kind: 'bars',
        max: Math.max(devine, robinson, max),
        bars: [
          {
            labelKey: 'calc.result.devine',
            value: devine,
            display: `${fmt(devine)} ${unit}`,
            color: C.green,
            highlight: true,
          },
          {
            labelKey: 'calc.result.robinson',
            value: robinson,
            display: `${fmt(robinson)} ${unit}`,
            color: C.blue,
          },
          {
            labelKey: 'calc.result.healthyRange',
            value: max,
            display: `${fmt(min)}–${fmt(max)} ${unit}`,
            color: C.lime,
          },
        ],
      },
    };
  },
};

export const leanmass: CalcConfig = {
  id: 'leanmass',
  fields: [
    { name: 'sex', kind: 'select', labelKey: 'calc.sex', default: 'male', options: SEX_OPTIONS },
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
      name: 'bodyFat',
      kind: 'number',
      labelKey: 'calc.bodyFat',
      unit: '%',
      min: 1,
      max: 60,
      step: 0.5,
      default: 18,
    },
  ],
  compute: (v, fmt, { body: unit }) => {
    const r = leanMass({
      sex: str(v, 'sex') as Sex,
      weightKg: num(v, 'weight'),
      heightCm: num(v, 'height'),
      bodyFatPct: num(v, 'bodyFat'),
    });
    if (r.boer <= 0) return null;
    return {
      primaryLabelKey: 'calc.result.leanMass',
      primaryValue: fmt(weightIn(r.boer, unit)),
      primaryUnit: unit,
      rows: [
        { labelKey: 'calc.result.lbmFromBf', value: `${fmt(weightIn(r.fromBf, unit))} ${unit}` },
        { labelKey: 'calc.result.fatMass', value: `${fmt(weightIn(r.fatMass, unit))} ${unit}` },
      ],
      chart: {
        kind: 'split',
        segments: [
          { labelKey: 'calc.result.leanMass', value: r.fromBf, color: C.green },
          { labelKey: 'calc.result.fatMass', value: r.fatMass, color: C.amber },
        ],
      },
    };
  },
};

export const whtr: CalcConfig = {
  id: 'whtr',
  fields: [
    {
      name: 'waist',
      kind: 'number',
      labelKey: 'calc.waist',
      unit: 'cm',
      min: 40,
      max: 200,
      step: 0.1,
      default: 85,
      measure: girthIn(33.5),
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
  ],
  compute: (v, fmt) => {
    const ratio = waistToHeight(num(v, 'waist'), num(v, 'height'));
    if (ratio <= 0) return null;
    return {
      primaryLabelKey: 'calc.result.whtr',
      primaryValue: fmt(ratio, { decimals: 2 }),
      noteKey: WHTR_NOTE[whtrBand(ratio)],
      chart: {
        kind: 'scale',
        value: ratio,
        min: 0.3,
        max: 0.7,
        segments: [
          { upto: 0.4, color: C.blue, labelKey: 'calc.whtr.low' },
          { upto: 0.5, color: C.green, labelKey: 'calc.whtr.healthy' },
          { upto: 0.6, color: C.yellow, labelKey: 'calc.whtr.increased' },
          { upto: 0.7, color: C.red, labelKey: 'calc.whtr.high' },
        ],
      },
    };
  },
};
