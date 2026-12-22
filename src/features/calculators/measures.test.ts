import { describe, expect, it } from 'vitest';

import { en } from '@/i18n/en';
import { es } from '@/i18n/es';
import { interpolate } from '@/i18n/interpolate';
import type { NumberStyle } from '@/lib/number-format';

import { calcFormat } from './_shared';
import { bmiConfig, bodyfat, ffmiConfig, idealweight, leanmass, whtr } from './configs/body';
import { heartrate, water } from './configs/cardio';
import { calsburned, deficit, macrosConfig, protein, tdeeConfig } from './configs/energy';
import { onerm, plates, wilks } from './configs/strength';
import { lbkgConfig, unitsConfig } from './configs/units';
import { KG_PER_LB, bmi, dotsScore, healthyWeightRange, oneRm } from './math';
import { type CalcUnits, metricValue, scaleOf, shownValue, valuesIn } from './measures';
import { initialCalcValues } from './prefill';
import type { CalcConfig, CalcValues, NumberField } from './types';

const KG: CalcUnits = { body: 'kg', equipment: 'kg' };
const LB: CalcUnits = { body: 'lb', equipment: 'lb' };
const fmt = calcFormat('comma-point');

const ALL: CalcConfig[] = [
  onerm,
  tdeeConfig,
  macrosConfig,
  bodyfat,
  bmiConfig,
  ffmiConfig,
  water,
  plates,
  idealweight,
  deficit,
  protein,
  leanmass,
  heartrate,
  whtr,
  wilks,
  calsburned,
  lbkgConfig,
  unitsConfig,
];

const numberField = (config: CalcConfig, name: string): NumberField => {
  const field = config.fields.find((f) => f.name === name);
  if (field?.kind !== 'number') throw new Error(`${config.id} has no number field ${name}`);
  return field;
};

const measured = ALL.flatMap((config) =>
  config.fields.flatMap((f) => (f.kind === 'number' && f.measure ? [{ config, field: f }] : [])),
);

/** Whether `value` is a stop of the slider, counted from `min`. */
const onGrid = (value: number, min: number, step: number) =>
  Math.abs((value - min) / step - Math.round((value - min) / step)) < 1e-9;

describe("each field's scale in the lifter's unit", () => {
  it('names its unit: kg and cm, or lb and inches', () => {
    for (const { field } of measured) {
      expect(scaleOf(field, KG).unit).toBe(field.unit);
      expect(scaleOf(field, LB).unit).toBe(field.unit === 'cm' ? 'in' : 'lb');
    }
  });

  it('runs a range of its own in lb and inches, never the metric numbers relabelled', () => {
    for (const { config, field } of measured) {
      const lb = scaleOf(field, LB);
      expect([config.id, lb.min, lb.max]).not.toEqual([config.id, field.min, field.max]);
      expect(lb.min).toBeLessThan(lb.max);
    }
    expect(scaleOf(numberField(bmiConfig, 'weight'), LB)).toMatchObject({
      unit: 'lb',
      min: 55,
      max: 770,
      step: 1,
    });
    expect(scaleOf(numberField(bmiConfig, 'height'), LB)).toMatchObject({
      unit: 'in',
      min: 35,
      max: 98.5,
      step: 0.5,
    });
    expect(scaleOf(numberField(bodyfat, 'waist'), LB)).toMatchObject({ unit: 'in', step: 0.25 });
    expect(scaleOf(numberField(deficit, 'rate'), LB)).toMatchObject({ min: 0.25, step: 0.25 });
  });

  it('opens on, and offers, only stops of its own slider', () => {
    for (const { field } of measured)
      for (const scale of [scaleOf(field, KG), scaleOf(field, LB)]) {
        const step = scale.step ?? 1;
        for (const value of [scale.default, ...(scale.presets ?? [])]) {
          expect(value).toBeGreaterThanOrEqual(scale.min);
          expect(value).toBeLessThanOrEqual(scale.max);
          expect(onGrid(value, scale.min, step)).toBe(true);
        }
      }
  });

  it("loads a pound rack's bars and milestones, the load sheet's lb bars", () => {
    expect(scaleOf(numberField(plates, 'bar'), LB)).toMatchObject({
      default: 45,
      presets: [45, 35, 25],
    });
    expect(scaleOf(numberField(plates, 'bar'), KG).presets).toEqual([20, 15, 10]);
    expect(scaleOf(numberField(plates, 'target'), LB).presets).toContain(225);
  });

  it('follows the body on the scale and the tape, the gym on the bar', () => {
    const gymInLb: CalcUnits = { body: 'kg', equipment: 'lb' };
    expect(scaleOf(numberField(wilks, 'bodyweight'), gymInLb).unit).toBe('kg');
    expect(scaleOf(numberField(wilks, 'total'), gymInLb).unit).toBe('lb');
    expect(scaleOf(numberField(onerm, 'weight'), gymInLb).unit).toBe('lb');
    expect(scaleOf(numberField(tdeeConfig, 'height'), gymInLb).unit).toBe('cm');
    expect(scaleOf(numberField(tdeeConfig, 'height'), { body: 'lb', equipment: 'kg' }).unit).toBe(
      'in',
    );
  });
});

describe('a measure between the field and the maths', () => {
  const weight = numberField(bmiConfig, 'weight');
  const waist = numberField(bodyfat, 'waist');

  it('shows kg and cm in lb and inches, to the cent', () => {
    expect(shownValue(weight, 80, LB)).toBe(176.37);
    expect(shownValue(waist, 85, LB)).toBe(33.46);
    expect(shownValue(weight, 80, KG)).toBe(80);
  });

  it('reads a typed pound back as the exact legal kg, and shows it as typed', () => {
    expect(metricValue(weight, 176, LB)).toBeCloseTo(176 * KG_PER_LB, 10);
    expect(metricValue(waist, 33.5, LB)).toBeCloseTo(85.09, 10);
    expect(shownValue(weight, metricValue(weight, 176, LB), LB)).toBe(176);
    expect(metricValue(weight, 80, KG)).toBe(80);
  });

  it('opens each calculator on the lb scale, held in kg and cm', () => {
    const v = initialCalcValues(bmiConfig, null, LB);
    expect(shownValue(weight, Number(v.weight), LB)).toBe(180);
    expect(v.weight).toBeCloseTo(180 * KG_PER_LB, 10);
    expect(v.height).toBeCloseTo(71 * 2.54, 10);
  });
});

describe('a unit switch while a calculator is open', () => {
  it('rewrites the fields and keeps what was typed', () => {
    const held = initialCalcValues(bmiConfig, null, KG);
    const field = numberField(bmiConfig, 'weight');
    // kg → lb → kg: the same 80 kg throughout, nothing re-seeded.
    expect(shownValue(field, Number(valuesIn(bmiConfig, held, LB).weight), LB)).toBe(176.37);
    expect(valuesIn(bmiConfig, held, KG)).toEqual(held);
    expect(bmiConfig.compute(valuesIn(bmiConfig, held, LB), fmt, LB)?.primaryValue).toBe('24.7');
  });

  it("holds a value inside the new unit's range, without losing it", () => {
    // 350 kg is 771.6 lb, past the lb slider's 770.
    const held: CalcValues = { ...initialCalcValues(bmiConfig, null, KG), weight: 350 };
    const shown = valuesIn(bmiConfig, held, LB);
    expect(shownValue(numberField(bmiConfig, 'weight'), Number(shown.weight), LB)).toBe(770);
    expect(held.weight).toBe(350);
    expect(valuesIn(bmiConfig, held, KG).weight).toBe(350);
  });

  it('loads the gym’s plates until the lifter picks a rack', () => {
    const held = initialCalcValues(plates, null, KG);
    expect(held.rack).toBeUndefined();
    expect(valuesIn(plates, held, KG).rack).toBe('kg');
    expect(valuesIn(plates, held, LB).rack).toBe('lb');
    expect(valuesIn(plates, { ...held, rack: 'kg' }, LB).rack).toBe('kg');
  });
});

describe('the maths, unchanged, in either unit', () => {
  it('gets the same kg and cm, so the same answer, whatever the fields show', () => {
    for (const config of ALL) {
      const values = initialCalcValues(config, null, KG);
      const [kg, lb] = [config.compute(values, fmt, KG), config.compute(values, fmt, LB)];
      // Only a weight in the result is written differently.
      const read = (r: typeof kg) => [config.id, r?.primaryValue, r?.noteKey];
      if (kg?.primaryUnit !== 'kg') expect(read(lb)).toEqual(read(kg));
    }
  });

  it('reads 180 lb at 71 in as the metric BMI of the same body', () => {
    const values = initialCalcValues(bmiConfig, null, LB);
    const result = bmiConfig.compute(values, fmt, LB);
    expect(result?.primaryValue).toBe(fmt(bmi(180 * KG_PER_LB, 71 * 2.54)));
    const range = healthyWeightRange(71 * 2.54);
    const lb = (kg: number) => fmt(Math.round((kg / KG_PER_LB) * 10) / 10);
    expect(result?.rows?.[0].value).toBe(`${lb(range.min)}–${lb(range.max)} lb`);
  });

  it('scores DOTS from kg, the total typed on an lb bar, the lifter on a kg scale', () => {
    const units: CalcUnits = { body: 'kg', equipment: 'lb' };
    const values = initialCalcValues(wilks, null, units);
    const result = wilks.compute(values, fmt, units);
    expect(result?.primaryValue).toBe(fmt(dotsScore('male', 90, 1100 * KG_PER_LB)));
    expect(result?.rows).toEqual([
      { labelKey: 'calc.liftTotal', value: '1,100 lb' },
      { labelKey: 'calc.bodyWeight', value: '90 kg' },
    ]);
  });

  // Beside "Lift total", which may be in another unit, a bare "Weight" read as the bar's.
  it("names the lifter's own weight as body weight, beside the lift total", () => {
    expect(numberField(wilks, 'bodyweight').labelKey).toBe('calc.bodyWeight');
    expect(numberField(wilks, 'total').labelKey).toBe('calc.liftTotal');
    expect(en['calc.bodyWeight']).toBe('Body weight');
    expect(es['calc.bodyWeight']).toBe('Peso corporal');
    // Every other calculator keeps its plain "Weight".
    expect(numberField(onerm, 'weight').labelKey).toBe('calc.weight');
  });
});

describe('a result in the lifter’s unit', () => {
  it('estimates a max on the weight as lifted: 225 lb × 5 is 262.5 lb', () => {
    const values = initialCalcValues(onerm, null, LB);
    const result = onerm.compute(values, fmt, LB);
    expect(result?.primaryValue).toBe(fmt(oneRm(225, 5, 'epley')));
    expect(result?.primaryValue).toBe('262.5');
    expect(result?.primaryUnit).toBe('lb');
    expect(result?.rows?.[1]).toEqual({ label: '90% · 4', value: '236.3 lb' });
  });

  it('plates a pound target on the pound rack', () => {
    const result = plates.compute(
      valuesIn(plates, initialCalcValues(plates, null, LB), LB),
      fmt,
      LB,
    );
    // 225 on a 45 lb bar: a 45 and a 45 a side.
    expect(result?.primaryValue).toBe('90');
    expect(result?.primaryUnit).toBe('lb');
    expect(result?.chart).toEqual({
      kind: 'barbell',
      plates: [{ plate: 45, count: 2 }],
      unit: 'lb',
    });
  });

  it('says what is left to lose in the unit typed: 200 → 180 lb is 20 lb', () => {
    const result = deficit.compute(initialCalcValues(deficit, null, LB), fmt, LB);
    expect(result?.rows?.[0]).toEqual({ labelKey: 'calc.result.toLose', value: '20 lb' });
    // 1 lb a week, through the maths' own kcal per kg.
    expect(result?.primaryValue).toBe(fmt(Math.round((KG_PER_LB * 7700) / 7)));
  });

  it('writes an ideal weight and a lean mass in pounds', () => {
    const ideal = idealweight.compute(initialCalcValues(idealweight, null, LB), fmt, LB);
    expect(ideal?.primaryUnit).toBe('lb');
    expect(ideal?.rows?.every((row) => row.value.endsWith(' lb'))).toBe(true);
    const lean = leanmass.compute(initialCalcValues(leanmass, null, LB), fmt, LB);
    expect(lean?.primaryUnit).toBe('lb');
  });

  it('keeps water in litres: the water card logs ml', () => {
    const result = water.compute(initialCalcValues(water, null, LB), fmt, LB);
    expect(result?.primaryUnit).toBe('L');
  });

  // The lean-basis note said "(2.2 g/kg)" to a lifter weighing in pounds.
  describe('the protein rate on lean mass', () => {
    const leanNote = (units: CalcUnits, style: NumberStyle, dict: Record<string, string>) => {
      const values = { ...initialCalcValues(macrosConfig, null, units), bodyFat: 15 };
      const result = macrosConfig.compute(values, calcFormat(style), units);
      expect(result?.noteKey).toBe('calc.macrosLeanBasis');
      return interpolate(dict['calc.macrosLeanBasis'], result?.noteVars, style);
    };

    it('writes g/kg in kg', () => {
      expect(leanNote(KG, 'comma-point', en)).toBe(
        'Protein is scaled to your lean mass (2.2 g/kg), not your bodyweight.',
      );
      expect(leanNote(KG, 'point-comma', es)).toBe(
        'La proteína se calcula con tu masa magra (2,2 g/kg), no con tu peso.',
      );
    });

    it('writes the same rate per pound in lb: 2.2 g/kg is 1.0 g/lb', () => {
      expect(leanNote(LB, 'comma-point', en)).toBe(
        'Protein is scaled to your lean mass (1.0 g/lb), not your bodyweight.',
      );
      expect(leanNote(LB, 'point-comma', es)).toBe(
        'La proteína se calcula con tu masa magra (1,0 g/lb), no con tu peso.',
      );
    });

    it('follows the body unit, not the gym', () => {
      expect(leanNote({ body: 'lb', equipment: 'kg' }, 'comma-point', en)).toContain('1.0 g/lb');
      expect(leanNote({ body: 'kg', equipment: 'lb' }, 'comma-point', en)).toContain('2.2 g/kg');
    });
  });
});
