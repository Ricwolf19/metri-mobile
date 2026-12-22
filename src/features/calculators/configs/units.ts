import type { TranslationKey } from '@/i18n/en';

import {
  AMOUNT_UNITS,
  type AmountUnit,
  KG_PER_LB,
  convertAmount,
  crossesDimension,
  kgToLb,
  lbToKg,
} from '../math';
import { round } from '../math/shared';
import { C, num, str } from '../_shared';
import type { CalcConfig, CalcFormat } from '../types';

/**
 * The lb ↔ kg converter, metrifitness.com's `lbkg` (its `configs/units.ts`): any amount
 * either way with the exact legal factor. The amount carries no unit of its own
 * — the direction says which it is — so it never follows the app's kg/lb setting.
 */
export const lbkgConfig: CalcConfig = {
  id: 'lbkg',
  fields: [
    {
      name: 'value',
      kind: 'number',
      labelKey: 'calc.value',
      min: 0,
      max: 1000,
      step: 0.5,
      default: 100,
      // Bumper plates, a 45 lb plate and the 135/225/315 lb bar totals.
      presets: [2.5, 10, 20, 45, 100, 135, 225, 315],
    },
    {
      name: 'direction',
      kind: 'select',
      labelKey: 'calc.direction',
      default: 'lbkg',
      options: [
        { value: 'lbkg', labelKey: 'calc.direction.lbkg' },
        { value: 'kglb', labelKey: 'calc.direction.kglb' },
      ],
    },
  ],
  compute: (v, fmt) => {
    const value = num(v, 'value');
    if (value <= 0) return null;
    const toKg = str(v, 'direction') !== 'kglb';
    const lb = toKg ? value : kgToLb(value);
    const kg = toKg ? lbToKg(value) : value;
    return {
      primaryLabelKey: toKg ? 'calc.result.kilograms' : 'calc.result.pounds',
      primaryValue: fmt(toKg ? kg : lb),
      primaryUnit: toKg ? 'kg' : 'lb',
      rows: [
        {
          labelKey: toKg ? 'calc.result.pounds' : 'calc.result.kilograms',
          value: toKg ? `${fmt(lb)} lb` : `${fmt(kg)} kg`,
        },
        // The exact factor, every decimal of it.
        {
          labelKey: 'calc.result.factor',
          value: `1 lb = ${fmt(KG_PER_LB, { maxDecimals: 8 })} kg`,
        },
        { label: '1 kg', value: `${fmt(kgToLb(1))} lb` },
      ],
      chart: {
        kind: 'bars',
        max: Math.max(lb, kg),
        bars: [
          { label: 'lb', value: lb, display: `${fmt(lb)} lb`, color: C.blue, highlight: !toKg },
          { label: 'kg', value: kg, display: `${fmt(kg)} kg`, color: C.lime, highlight: toKg },
        ],
      },
    };
  },
};

const AMOUNT_LABEL: Record<AmountUnit, TranslationKey> = {
  kg: 'calc.unit.kg',
  g: 'calc.unit.g',
  lb: 'calc.unit.lb',
  oz: 'calc.unit.oz',
  l: 'calc.unit.l',
  ml: 'calc.unit.ml',
  floz: 'calc.unit.floz',
  cup: 'calc.unit.cup',
  tbsp: 'calc.unit.tbsp',
  tsp: 'calc.unit.tsp',
};

/** Symbols that read the same in both languages; cups and spoons have none,
 * so their result carries the unit in its label alone. */
const AMOUNT_SYMBOL: Partial<Record<AmountUnit, string>> = {
  kg: 'kg',
  g: 'g',
  lb: 'lb',
  oz: 'oz',
  l: 'L',
  ml: 'mL',
  floz: 'fl oz',
};

const AMOUNT_UNIT_IDS = Object.keys(AMOUNT_UNITS) as AmountUnit[];

const AMOUNT_OPTIONS = AMOUNT_UNIT_IDS.map((unit) => ({
  value: unit,
  labelKey: AMOUNT_LABEL[unit],
}));

/** A kept run or a typed param can carry any string; only a known unit converts. */
const isAmountUnit = (value: string): value is AmountUnit => Object.hasOwn(AMOUNT_UNITS, value);

/** Two decimals from 1 up; under 1, three significant digits, so a teaspoon in litres reads
 * 0.00493 rather than 0. The web's rule, written in the lifter's style. */
const amount = (n: number, fmt: CalcFormat): string =>
  n >= 1
    ? fmt(round(n, 2), { maxDecimals: 2 })
    : fmt(Number(n.toPrecision(3)), { maxDecimals: 10 });

/**
 * The unit converter, metrifitness.com's `units` (its `configs/units.ts`): any amount between
 * kilos, grams, pounds, ounces, litres, millilitres and US kitchen measures. The result lists
 * the same amount in every unit of the target's kind; crossing mass and volume reads the
 * amount as water. Like the lb ↔ kg converter its units are its own fields, so it follows
 * neither of the app's settings.
 */
export const unitsConfig: CalcConfig = {
  id: 'units',
  fields: [
    {
      name: 'value',
      kind: 'number',
      labelKey: 'calc.value',
      min: 0,
      max: 10000,
      step: 0.5,
      default: 100,
      presets: [1, 5, 10, 100, 250, 500, 1000],
    },
    {
      name: 'from',
      kind: 'select',
      labelKey: 'calc.unit.from',
      default: 'g',
      options: AMOUNT_OPTIONS,
    },
    {
      name: 'to',
      kind: 'select',
      labelKey: 'calc.unit.to',
      default: 'oz',
      options: AMOUNT_OPTIONS,
    },
  ],
  compute: (v, fmt) => {
    const value = num(v, 'value');
    const from = str(v, 'from');
    const to = str(v, 'to');
    if (!(value > 0 && Number.isFinite(value)) || !isAmountUnit(from) || !isAmountUnit(to)) {
      return null;
    }
    const kind = AMOUNT_UNITS[to].dimension;
    return {
      primaryLabelKey: AMOUNT_LABEL[to],
      primaryValue: amount(convertAmount(value, from, to), fmt),
      primaryUnit: AMOUNT_SYMBOL[to],
      rows: AMOUNT_UNIT_IDS.filter(
        (unit) => unit !== to && AMOUNT_UNITS[unit].dimension === kind,
      ).map((unit) => ({
        labelKey: AMOUNT_LABEL[unit],
        value: amount(convertAmount(value, from, unit), fmt),
      })),
      noteKey: crossesDimension(from, to) ? 'calc.unit.asWater' : undefined,
    };
  },
};
