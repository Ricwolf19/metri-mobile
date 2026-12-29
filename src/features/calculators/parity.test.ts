import { describe, expect, it } from 'vitest';

import { calcFormat } from './_shared';
import * as bodyConfigs from './configs/body';
import { bodyfat, ffmiConfig, whtr } from './configs/body';
import * as cardioConfigs from './configs/cardio';
import * as energyConfigs from './configs/energy';
import { deficit, macrosConfig, tdeeConfig } from './configs/energy';
import * as strengthConfigs from './configs/strength';
import { plates } from './configs/strength';
import * as unitConfigs from './configs/units';
import { KG_PER_LB } from './math';
import type { CalcUnits } from './measures';
import { initialCalcValues } from './prefill';
import type { CalcConfig, CalcValues } from './types';

const fmt = calcFormat('comma-point');
const KG: CalcUnits = { body: 'kg', equipment: 'kg' };
const numberField = (config: CalcConfig, name: string) => {
  const field = config.fields.find((f) => f.name === name);
  if (field?.kind !== 'number') throw new Error(`${config.id} has no number field ${name}`);
  return field;
};

/**
 * The calculators read as metrifitness.com's (`lib/calculators/configs`): the same
 * fields, ranges, quick values, hints and notes.
 */
describe("the calculators against metrifitness.com's", () => {
  // The slider's last stop used to be 60, where the model reads body fat as
  // unknown (`bodyFatPct < 60`): dragging to the end silently put protein back
  // on bodyweight.
  it('keeps the macros body fat slider under the 60 the model reads as unknown', () => {
    const field = numberField(macrosConfig, 'bodyFat');
    expect(field.max).toBe(59.5);
    const values: CalcValues = {
      ...initialCalcValues(macrosConfig, null, KG),
      bodyFat: field.max,
    };
    expect(macrosConfig.compute(values, fmt, KG)?.noteKey).toBe('calc.macrosLeanBasis');
  });

  it('says what the macro split rests on', () => {
    const base = initialCalcValues(macrosConfig, null, KG);
    expect(macrosConfig.compute(base, fmt, KG)?.noteKey).toBeUndefined();
    const lean = macrosConfig.compute({ ...base, bodyFat: 15 }, fmt, KG);
    expect(lean?.noteKey).toBe('calc.macrosLeanBasis');
    expect(lean?.noteVars).toEqual({ rate: '2.2', unit: 'kg' });
    // 120 kg on 800 kcal: protein and fat alone pass the calories.
    expect(macrosConfig.compute({ ...base, calories: 800, weight: 120 }, fmt, KG)?.noteKey).toBe(
      'calc.macrosCarbsExhausted',
    );
  });

  // A cut and a bulk start 10 % under and over maintenance, as the web's TDEE rows do (its
  // `configs/energy.test.ts` holds the same numbers): −500 was a 20 % deficit on a light budget.
  it('starts the TDEE rows at −10 % and +10 % of maintenance', () => {
    const result = tdeeConfig.compute(
      {
        formula: 'mifflin',
        sex: 'male',
        weight: 65,
        height: 164,
        age: 22,
        activity: 'moderate',
        bodyFat: 19.3,
      },
      fmt,
      KG,
    );
    const row = (key: string) => result?.rows?.find((r) => r.labelKey === key)?.value;
    expect(result?.primaryValue).toBe('2,434');
    expect(row('calc.result.cut')).toBe('2,191 kcal');
    expect(row('calc.result.bulk')).toBe('2,677 kcal');
  });

  // The web's `configs/body.test.ts` holds the same ranges.
  describe('FFMI', () => {
    const read = (values: CalcValues) => ffmiConfig.compute(values, fmt, KG);
    /** A woman whose raw FFMI is `raw`: at 200 cm and 50 % fat it is weight ÷ 8. */
    const woman = (raw: number) =>
      read({ sex: 'female', weight: raw * 8, height: 200, bodyFat: 50 });

    it('grades a woman on her raw FFMI', () => {
      // 68 kg at 32 % is 46.24 kg fat-free, over 1.70² (2.89): 16. The men's height
      // adjustment would read 16.6, a range higher.
      expect(read({ sex: 'female', weight: 68, height: 170, bodyFat: 32 })).toMatchObject({
        primaryLabelKey: 'calc.result.ffmiRaw',
        primaryValue: '16',
        noteKey: 'calc.ffmi.average',
        rows: [{ labelKey: 'calc.result.ffmi', value: '16.6' }],
      });
    });

    it.each([
      [14.9, 'calc.ffmi.below'],
      [15, 'calc.ffmi.average'],
      [16.5, 'calc.ffmi.aboveAverage'],
      [18, 'calc.ffmi.excellent'],
      [19, 'calc.ffmi.superior'],
      [23.9, 'calc.ffmi.superior'],
      [24, 'calc.ffmi.rare'],
    ])("puts a woman's %s in %s", (raw, note) => {
      expect(woman(raw)?.noteKey).toBe(note);
    });

    it("draws a woman's scale on her own ranges", () => {
      const chart = woman(16)?.chart;
      if (chart?.kind !== 'scale') throw new Error('FFMI drew no scale');
      expect([chart.min, chart.max, chart.value]).toEqual([13, 28, 16]);
      expect(chart.segments.map((s) => s.upto)).toEqual([15, 16.5, 18, 19, 24, 28]);
    });

    it('reads a man, and a run kept before the sex field, as it always did', () => {
      // 80 kg at 15 % is 68 kg fat-free, over 1.80² (3.24): 21, above average.
      const man = read({ sex: 'male', weight: 80, height: 180, bodyFat: 15 });
      expect(man).toMatchObject({
        primaryLabelKey: 'calc.result.ffmi',
        primaryValue: '21',
        noteKey: 'calc.ffmi.aboveAverage',
        rows: [{ labelKey: 'calc.result.ffmiRaw', value: '21' }],
        chart: { min: 16, max: 30 },
      });
      const chart = man?.chart;
      expect(chart?.kind === 'scale' && chart.segments.map((s) => s.upto)).toEqual([
        18, 20, 22, 23, 26, 30,
      ]);
      expect(read({ weight: 80, height: 180, bodyFat: 15 })).toEqual(man);
    });
  });

  // The web's `configs/energy.test.ts` holds the same line.
  it('warns when a cut loses over 1 % of body weight a week', () => {
    const note = (current: number, goal: number, rate: number) =>
      deficit.compute({ current, goal, rate }, fmt, KG)?.noteKey;
    // 1 kg a week is 1.8 % of 55 kg and 0.9 % of 110 kg.
    expect(note(55, 50, 1)).toBe('calc.deficit.fast');
    expect(note(110, 90, 1)).toBe('calc.deficit.lose');
    // Exactly 1 % says nothing, nor does 1.5 lb a week at 150 lb once held in kg.
    expect(note(90, 60, 0.9)).toBe('calc.deficit.lose');
    expect(note(150 * KG_PER_LB, 60, 1.5 * KG_PER_LB)).toBe('calc.deficit.lose');
    expect(note(55, 60, 1)).toBe('calc.deficit.gain');
  });

  it('reads a tape to the millimetre', () => {
    for (const name of ['neck', 'waist', 'hip']) expect(numberField(bodyfat, name).step).toBe(0.1);
    expect(numberField(whtr, 'waist').step).toBe(0.1);
  });

  it('offers the plate calculator its quick values', () => {
    expect(numberField(plates, 'target').presets).toEqual([60, 80, 100, 120, 140, 160, 180, 200]);
    expect(numberField(plates, 'bar').presets).toEqual([20, 15, 10]);
  });

  // `RangeField`'s slider snaps to the step counted from `min` (Radix's rule): a default, a
  // quick value or a max off that grid is a number the slider can never land on.
  it('sets every range, in both units, on its own grid', () => {
    const configs: CalcConfig[] = [
      bodyConfigs,
      cardioConfigs,
      energyConfigs,
      strengthConfigs,
      unitConfigs,
    ].flatMap((module) => Object.values(module));
    expect(configs).toHaveLength(18);
    const offGrid: string[] = [];
    for (const config of configs)
      for (const field of config.fields) {
        if (field.kind !== 'number') continue;
        const scales = field.measure ? [field, field.measure.imperial] : [field];
        for (const { min, max, step = 1, default: start, presets = [] } of scales)
          for (const value of [max, start, ...presets]) {
            const stops = (value - min) / step;
            if (value < min || value > max || Math.abs(stops - Math.round(stops)) > 1e-9)
              offGrid.push(`${config.id}.${field.name}: ${value}`);
          }
      }
    expect(offGrid).toEqual([]);
  });

  // metrifitness.com's `unitsConfig`: the same amount scale, chips and opening units.
  it('opens the unit converter on 100 g to ounces, over the web scale', () => {
    expect(unitConfigs.unitsConfig.fields.map((f) => f.name)).toEqual(['value', 'from', 'to']);
    const value = numberField(unitConfigs.unitsConfig, 'value');
    expect([value.min, value.max, value.step, value.default]).toEqual([0, 10000, 0.5, 100]);
    expect(value.presets).toEqual([1, 5, 10, 100, 250, 500, 1000]);
    const selects = unitConfigs.unitsConfig.fields.flatMap((f) =>
      f.kind === 'select' ? [[f.default, f.options.map((o) => o.value)]] : [],
    );
    const all = ['kg', 'g', 'lb', 'oz', 'l', 'ml', 'floz', 'cup', 'tbsp', 'tsp'];
    expect(selects).toEqual([
      ['g', all],
      ['oz', all],
    ]);
  });

  it('points from the fields to what finds their value', () => {
    expect(numberField(macrosConfig, 'calories').hint?.route?.id).toBe('tdee');
    const bodyFat = numberField(tdeeConfig, 'bodyFat');
    expect(bodyFat.hint?.set).toEqual({
      field: 'formula',
      value: 'katch',
      labelKey: 'calc.hint.useKatch',
    });
  });
});
