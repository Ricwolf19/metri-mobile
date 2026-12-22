import { describe, expect, it } from 'vitest';

import { calcFormat } from '../_shared';
import { lbkgConfig, unitsConfig } from '../configs/units';
import type { CalcUnits } from '../measures';
import { initialCalcValues } from '../prefill';
import { KG_PER_LB, convertAmount, crossesDimension, kgToLb, lbToKg } from './units';

const KG: CalcUnits = { body: 'kg', equipment: 'kg' };
const LB: CalcUnits = { body: 'lb', equipment: 'lb' };

describe('lb ↔ kg', () => {
  it('converts with the exact legal factor, to two decimals', () => {
    expect(KG_PER_LB).toBe(0.45359237);
    expect(lbToKg(225)).toBe(102.06);
    expect(lbToKg(45)).toBe(20.41);
    expect(kgToLb(100)).toBe(220.46);
    expect(kgToLb(20)).toBe(44.09);
  });

  it('reads nothing from zero, a negative or a non-number', () => {
    expect(lbToKg(0)).toBe(0);
    expect(kgToLb(-5)).toBe(0);
    expect(lbToKg(Number.NaN)).toBe(0);
  });
});

describe('the converter', () => {
  const fmt = calcFormat('comma-point');
  const base = initialCalcValues(lbkgConfig, null, KG);

  it('opens on 100 lb to kilograms, as on metrifitness.com', () => {
    const result = lbkgConfig.compute(base, fmt, KG);
    expect(result?.primaryValue).toBe('45.36');
    expect(result?.primaryUnit).toBe('kg');
    expect(result?.rows?.[0]).toEqual({ labelKey: 'calc.result.pounds', value: '100 lb' });
  });

  it('goes the other way', () => {
    const result = lbkgConfig.compute({ ...base, value: 100, direction: 'kglb' }, fmt, KG);
    expect(result?.primaryValue).toBe('220.46');
    expect(result?.primaryUnit).toBe('lb');
  });

  it("writes the factor whole, in the lifter's style", () => {
    const result = lbkgConfig.compute(base, calcFormat('point-comma'), KG);
    expect(result?.rows?.[1].value).toBe('1 lb = 0,45359237 kg');
  });

  // Owner's call, 2026-12-01: the calculators follow the lifter's units — all but this one,
  // whose direction already says which unit the amount is in.
  it("reads the same whatever the lifter's units", () => {
    expect(initialCalcValues(lbkgConfig, null, LB)).toEqual(base);
    expect(lbkgConfig.compute(base, fmt, LB)).toEqual(lbkgConfig.compute(base, fmt, KG));
  });

  it('has no result for nothing', () => {
    expect(lbkgConfig.compute({ ...base, value: 0 }, fmt, KG)).toBeNull();
  });
});

describe('kitchen amounts', () => {
  it('converts by the legal definitions', () => {
    expect(convertAmount(1, 'lb', 'oz')).toBeCloseTo(16, 10);
    expect(convertAmount(1, 'oz', 'g')).toBeCloseTo(28.349523125, 10);
    expect(convertAmount(1, 'cup', 'floz')).toBeCloseTo(8, 10);
    expect(convertAmount(1, 'tbsp', 'tsp')).toBeCloseTo(3, 10);
    expect(convertAmount(2.5, 'l', 'ml')).toBe(2500);
  });

  it('reads nothing from zero, a negative or a non-number', () => {
    expect(convertAmount(0, 'g', 'oz')).toBe(0);
    expect(convertAmount(-1, 'g', 'oz')).toBe(0);
    expect(convertAmount(Number.NaN, 'g', 'oz')).toBe(0);
  });

  it('knows when mass meets volume', () => {
    expect(crossesDimension('g', 'ml')).toBe(true);
    expect(crossesDimension('cup', 'tsp')).toBe(false);
  });
});

describe('the unit converter', () => {
  const fmt = calcFormat('comma-point');
  const base = initialCalcValues(unitsConfig, null, KG);

  it('opens on 100 g in ounces, as on metrifitness.com, and lists every other mass', () => {
    const result = unitsConfig.compute(base, fmt, KG);
    expect(result?.primaryValue).toBe('3.53');
    expect(result?.primaryUnit).toBe('oz');
    expect(result?.rows).toEqual([
      { labelKey: 'calc.unit.kg', value: '0.1' },
      { labelKey: 'calc.unit.g', value: '100' },
      { labelKey: 'calc.unit.lb', value: '0.22' },
    ]);
    expect(result?.noteKey).toBeUndefined();
  });

  it('keeps three significant digits under 1, so a teaspoon in litres still shows', () => {
    const result = unitsConfig.compute({ value: 1, from: 'tsp', to: 'l' }, fmt, KG);
    expect(result?.primaryValue).toBe('0.00493');
    expect(result?.primaryUnit).toBe('L');
  });

  it("writes the amount in the lifter's style", () => {
    const result = unitsConfig.compute(
      { value: 10, from: 'kg', to: 'oz' },
      calcFormat('point-comma'),
      KG,
    );
    expect(result?.primaryValue).toBe('352,74');
  });

  it('reads an amount across mass and volume as water, and says so', () => {
    const result = unitsConfig.compute({ value: 250, from: 'g', to: 'cup' }, fmt, KG);
    expect(result?.primaryValue).toBe('1.06');
    expect(result?.primaryUnit).toBeUndefined();
    expect(result?.noteKey).toBe('calc.unit.asWater');
  });

  it('has no result for nothing or an unknown unit', () => {
    expect(unitsConfig.compute({ ...base, value: 0 }, fmt, KG)).toBeNull();
    expect(unitsConfig.compute({ ...base, to: 'stone' }, fmt, KG)).toBeNull();
  });

  it("reads the same whatever the lifter's units", () => {
    expect(initialCalcValues(unitsConfig, null, LB)).toEqual(base);
    expect(unitsConfig.compute(base, fmt, LB)).toEqual(unitsConfig.compute(base, fmt, KG));
  });
});
