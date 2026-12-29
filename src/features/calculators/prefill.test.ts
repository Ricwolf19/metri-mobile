import { describe, expect, it } from 'vitest';

import { calcFormat } from './_shared';
import { bmiConfig, bodyfat, ffmiConfig, idealweight, leanmass, whtr } from './configs/body';
import { heartrate, water } from './configs/cardio';
import { calsburned, deficit, macrosConfig, protein, tdeeConfig } from './configs/energy';
import { onerm, plates, wilks } from './configs/strength';
import { lbkgConfig, unitsConfig } from './configs/units';
import { waterTarget } from '@/features/nutrition/water';

import { buildCalcFacts, type SavedCalc } from './facts';
import { KG_PER_LB, bodyFatNavy } from './math';
import { type CalcUnits, shownValue, valuesIn } from './measures';
import {
  applyFactsToValues,
  type CalcFacts,
  defaultCalcValues,
  initialCalcValues,
  PREFILL,
  seedCalcValues,
  withDefaults,
} from './prefill';
import type { CalcConfig, CalcId, CalcValues, NumberField } from './types';

const KG: CalcUnits = { body: 'kg', equipment: 'kg' };

// The configs directly: the registry pulls in SVG components vitest can't load.
const CALCULATORS: Record<CalcId, CalcConfig> = {
  onerm,
  tdee: tdeeConfig,
  macros: macrosConfig,
  bodyfat,
  bmi: bmiConfig,
  ffmi: ffmiConfig,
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
  lbkg: lbkgConfig,
  units: unitsConfig,
};

const NONE: CalcFacts = {
  sex: null,
  age: null,
  heightCm: null,
  weightKg: null,
  bodyFatPct: null,
  activity: null,
  bmrFormula: null,
  maintenanceKcal: null,
  restingHr: null,
  waistCm: null,
  neckCm: null,
  hipsCm: null,
  goal: null,
  targetWeightKg: null,
  rateKgPerWeek: null,
};

const FACTS: CalcFacts = {
  ...NONE,
  sex: 'female',
  age: 31,
  heightCm: 165,
  weightKg: 62.4,
  bodyFatPct: 24,
  activity: 'active',
  neckCm: 32,
  waistCm: 71.5,
  hipsCm: 97,
};

const def = (config: CalcConfig, name: string) =>
  config.fields.find((f) => f.name === name)?.default;

const field = (config: CalcConfig, name: string) =>
  config.fields.find((f) => f.name === name) as NumberField;

describe('initialCalcValues', () => {
  it('opens the body-fat calculator on the lifter and their latest tape', () => {
    const v = initialCalcValues(bodyfat, FACTS, KG);
    expect(v).toMatchObject({ sex: 'female', height: 165, neck: 32, waist: 71.5, hip: 97 });
  });

  it("opens FFMI on the lifter's own sex, so a woman reads women's ranges", () => {
    const v = initialCalcValues(ffmiConfig, FACTS, KG);
    expect(v).toEqual({ sex: 'female', weight: 62.4, height: 165, bodyFat: 24 });
  });

  // The regression C1 names: check-in and calculator must agree on the same
  // person — including a tape off the field's 0.5 step (inches typed in).
  it('makes the calculator and the check-in estimate compute the same body fat', () => {
    const tape = { neckCm: 32.39, waistCm: 71.12, hipsCm: 97.03 };
    const calc = bodyfat.compute(
      initialCalcValues(bodyfat, { ...FACTS, ...tape }, KG),
      calcFormat('comma-point'),
      KG,
    );
    const checkin = bodyFatNavy({
      sex: 'female',
      heightCm: 165,
      neckCm: tape.neckCm,
      waistCm: tape.waistCm,
      hipCm: tape.hipsCm,
    });
    expect(calc?.primaryValue).toContain(String(checkin));
  });

  it('never treats the load on the bar as body weight', () => {
    expect(initialCalcValues(onerm, FACTS, KG).weight).toBe(def(onerm, 'weight'));
    expect(initialCalcValues(plates, FACTS, KG).target).toBe(def(plates, 'target'));
  });

  it('never reads the activity level as an exercise', () => {
    expect(initialCalcValues(calsburned, FACTS, KG)).toMatchObject({
      activity: def(calsburned, 'activity'),
      weight: 62.4,
    });
  });

  it('falls back to defaults for unknown, invalid or out-of-range values', () => {
    const v = initialCalcValues(
      tdeeConfig,
      {
        ...FACTS,
        activity: 'couch',
        heightCm: 20,
        age: null,
      },
      KG,
    );
    expect(v.activity).toBe(def(tdeeConfig, 'activity'));
    expect(v.height).toBe(def(tdeeConfig, 'height'));
    expect(v.age).toBe(def(tdeeConfig, 'age'));
    expect(v.weight).toBe(62.4);
  });

  it('is just the defaults without facts', () => {
    for (const config of [bodyfat, tdeeConfig, deficit]) {
      const v = initialCalcValues(config, null, KG);
      for (const f of config.fields) expect(v[f.name]).toBe(f.default);
    }
  });
});

describe('applyFactsToValues', () => {
  const seed = (config: CalcConfig, facts: CalcFacts) =>
    applyFactsToValues(config, initialCalcValues(config, null, KG), facts, KG);

  it('fills the formula and body fat in TDEE', () => {
    const { values, changed } = seed(tdeeConfig, { ...FACTS, bmrFormula: 'katch' });
    expect(changed).toBe(true);
    expect(values).toMatchObject({ sex: 'female', age: 31, bodyFat: 24, formula: 'katch' });
  });

  it('seeds macros from maintenance and the phase, the deficit from the cut', () => {
    const facts = {
      ...FACTS,
      maintenanceKcal: 2380,
      goal: 'cut',
      targetWeightKg: 56.4,
      rateKgPerWeek: 0.5,
    };
    expect(seed(macrosConfig, facts).values).toMatchObject({
      calories: 2380,
      weight: 62.4,
      goal: 'cut',
      bodyFat: 24,
    });
    expect(seed(deficit, facts).values).toMatchObject({ current: 62.4, goal: 56.4, rate: 0.5 });
    expect(seed(protein, facts).values).toMatchObject({ weight: 62.4, goal: 'cut' });
  });

  it('keeps the precision the field commits at, never the step', () => {
    expect(seed(bodyfat, { ...FACTS, hipsCm: 98.263 }).values.hip).toBe(98.26);
  });

  it('skips a fact the field cannot take, and reports when nothing moved', () => {
    const { values, changed } = seed(heartrate, { ...NONE, age: 7 });
    expect(values.age).toBe(def(heartrate, 'age'));
    expect(changed).toBe(false);
    expect(seed(onerm, FACTS).changed).toBe(false);
  });

  it("names every field a fact landed in, in the calculator's order", () => {
    const { filled } = seed(tdeeConfig, { ...FACTS, bmrFormula: 'katch' });
    expect(filled).toEqual(['sex', 'age', 'height', 'weight', 'bodyFat', 'activity', 'formula']);
  });

  // The field holds the lifter's own value, whatever the default happened to be.
  it('counts a fact that matches the default as filled, but not as a change', () => {
    const male = { ...NONE, sex: 'male' };
    expect(seed(idealweight, male)).toMatchObject({ changed: false, filled: ['sex'] });
  });

  it('leaves out a fact the field refused, and every field of a calculator with no map', () => {
    expect(seed(heartrate, { ...NONE, age: 7, restingHr: 58 }).filled).toEqual(['resting']);
    expect(seed(onerm, FACTS).filled).toEqual([]);
    expect(seed(lbkgConfig, FACTS).filled).toEqual([]);
  });

  it('only maps fields that exist on each calculator', () => {
    for (const [id, map] of Object.entries(PREFILL)) {
      const names = CALCULATORS[id as CalcId].fields.map((f) => f.name);
      for (const field of Object.keys(map)) expect(names).toContain(field);
    }
  });
});

describe('seedCalcValues', () => {
  it('opens on the facts and says which fields they filled', () => {
    const { values, filled } = seedCalcValues(bodyfat, FACTS, KG);
    expect(values).toMatchObject({ sex: 'female', height: 165, neck: 32, waist: 71.5, hip: 97 });
    expect(filled).toEqual(['sex', 'height', 'neck', 'waist', 'hip']);
  });

  it('fills nothing without facts', () => {
    expect(seedCalcValues(bmiConfig, null, KG)).toEqual({
      values: defaultCalcValues(bmiConfig, KG),
      filled: [],
    });
  });

  it('is what initialCalcValues opens on', () => {
    for (const config of Object.values(CALCULATORS))
      expect(initialCalcValues(config, FACTS, KG)).toEqual(
        seedCalcValues(config, FACTS, KG).values,
      );
  });

  // The app leads the web: a bulk's plan seeds the deficit calculator, read as a surplus.
  it("opens the deficit calculator on a bulk's planned end weight", () => {
    const facts = buildCalcFacts({
      profile: null,
      logs: {
        weightKg: 70,
        bodyFatPct: null,
        tape: {},
        goal: {
          phase: 'bulk',
          startWeightKg: 70,
          rateKgPerWeek: 0.25,
          durationWeeks: 16,
          tdeeAtStart: null,
        },
      },
      saved: [],
      now: new Date('2026-12-01T12:00:00Z'),
    });
    const { values, filled } = seedCalcValues(deficit, facts, KG);
    expect(values).toMatchObject({ current: 70, goal: 74, rate: 0.25 });
    expect(filled).toEqual(['current', 'goal', 'rate']);
    expect(deficit.compute(values, calcFormat('comma-point'), KG)?.primaryLabelKey).toBe(
      'calc.result.dailySurplus',
    );
  });

  // As on the web (2026-12-02): an end weight only means something at its own pace. Beside
  // the rate field's default 0.5, a 0.07 kg-a-week bulk's end weight quoted ~550 kcal a day.
  it("seeds a bulk's end weight only with a pace the rate field takes", () => {
    const bulk = (rateKgPerWeek: number) =>
      buildCalcFacts({
        profile: null,
        logs: {
          weightKg: 70,
          bodyFatPct: null,
          tape: {},
          goal: {
            phase: 'bulk',
            startWeightKg: 70,
            rateKgPerWeek,
            durationWeeks: 16,
            tdeeAtStart: null,
          },
        },
        saved: [],
        now: new Date('2026-12-01T12:00:00Z'),
      });
    const LB: CalcUnits = { body: 'lb', equipment: 'lb' };

    // Under the field's 0.1 kg: neither the pace nor the end weight, the current weight still.
    const slow = seedCalcValues(deficit, bulk(0.07), KG);
    expect(slow.filled).toEqual(['current']);
    expect(slow.values).toEqual({ ...defaultCalcValues(deficit, KG), current: 70 });

    // 0.105 kg is a kg field's 0.11, but under the lb field's 0.25 lb (about 0.113 kg).
    expect(seedCalcValues(deficit, bulk(0.105), KG).filled).toEqual(['current', 'goal', 'rate']);
    const inLb = seedCalcValues(deficit, bulk(0.105), LB);
    expect(inLb.filled).toEqual(['current']);
    expect(inLb.values).toEqual({ ...defaultCalcValues(deficit, LB), current: 70 });
  });
});

describe('withDefaults', () => {
  const LB: CalcUnits = { body: 'lb', equipment: 'lb' };

  it("puts the named fields back on the calculator's defaults, keeping every other value", () => {
    const opened = seedCalcValues(tdeeConfig, FACTS, KG).values;
    // The lifter moved the weight themselves: "Use defaults" leaves it.
    const edited = { ...opened, weight: 70 };
    const cleared = withDefaults(tdeeConfig, edited, ['sex', 'age', 'height', 'activity'], KG);
    expect(cleared).toMatchObject({
      sex: def(tdeeConfig, 'sex'),
      age: def(tdeeConfig, 'age'),
      height: def(tdeeConfig, 'height'),
      activity: def(tdeeConfig, 'activity'),
      weight: 70,
      bodyFat: 24,
    });
  });

  it("uses the defaults of the lifter's units", () => {
    const opened = seedCalcValues(bmiConfig, FACTS, LB);
    const cleared = withDefaults(bmiConfig, opened.values, opened.filled, LB);
    expect(cleared).toEqual(defaultCalcValues(bmiConfig, LB));
    expect(shownValue(field(bmiConfig, 'weight'), Number(cleared.weight), LB)).toBe(180);
  });

  it('touches nothing when no field is named', () => {
    const values = seedCalcValues(water, FACTS, KG).values;
    expect(withDefaults(water, values, [], KG)).toEqual(values);
  });
});

describe('usedWhen', () => {
  it('only gates on a select that exists in the same calculator', () => {
    for (const config of Object.values(CALCULATORS))
      for (const f of config.fields)
        if (f.usedWhen) {
          const gate = config.fields.find((g) => g.name === f.usedWhen?.field);
          expect(gate?.kind).toBe('select');
          // Every gated value is one the select can actually hold.
          for (const v of f.usedWhen.values)
            expect(gate?.kind === 'select' && gate.options.some((o) => o.value === v)).toBe(true);
        }
  });
});

describe('a run kept in kg, opened in lb', () => {
  const LB: CalcUnits = { body: 'lb', equipment: 'lb' };
  const fmt = calcFormat('comma-point');
  const NOW = new Date('2026-12-01T12:00:00Z');
  // Kept runs hold kg and cm — those kept before the calculators followed the units, and
  // those kept since, whatever the fields showed.
  const tdee: SavedCalc = {
    calcId: 'tdee',
    inputs: { sex: 'male', age: 30, height: 180, weight: 80, activity: 'moderate' },
    createdAt: NOW,
  };
  const hydration: SavedCalc = {
    calcId: 'water',
    inputs: { weight: 80, activity: 'moderate' },
    createdAt: NOW,
  };
  const facts = buildCalcFacts({
    profile: null,
    logs: { weightKg: null, bodyFatPct: null, tape: {}, goal: null },
    saved: [tdee, hydration],
    now: NOW,
  });
  it("opens on the same body in the lifter's unit, and works out the same", () => {
    const lb = initialCalcValues(tdeeConfig, facts, LB);
    expect(shownValue(field(tdeeConfig, 'height'), Number(lb.height), LB)).toBe(70.87);
    expect(shownValue(field(tdeeConfig, 'weight'), Number(lb.weight), LB)).toBe(176.37);
    expect(tdeeConfig.compute(lb, fmt, LB)?.primaryValue).toBe(
      tdeeConfig.compute(initialCalcValues(tdeeConfig, facts, KG), fmt, KG)?.primaryValue,
    );
  });

  // C1 in inches: taken back from the inch field's cent, this neck and waist read 14.7 %
  // where the check-in's estimate of the same tape said 14.6.
  it('agrees with the check-in on a tape shown in inches', () => {
    const tape = { sex: 'male', heightCm: 178.3, neckCm: 30, waistCm: 74.8 };
    const values = initialCalcValues(bodyfat, { ...FACTS, ...tape }, LB);
    expect(values).toMatchObject({ height: 178.3, neck: 30, waist: 74.8 });
    expect(shownValue(field(bodyfat, 'waist'), Number(values.waist), LB)).toBe(29.45);
    const checkin = bodyFatNavy({
      sex: 'male',
      heightCm: tape.heightCm,
      neckCm: tape.neckCm,
      waistCm: tape.waistCm,
      hipCm: 0,
    });
    expect(bodyfat.compute(values, fmt, LB)?.primaryValue).toBe(fmt(checkin));
  });

  // Rounded to the kg's cent on the way back in, a run kept from 177 lb reopened on 177.01.
  it('reopens a run kept in pounds on the pounds it was kept at', () => {
    const inputs = { ...(tdee.inputs as CalcValues), weight: 177 * KG_PER_LB };
    const typed = valuesIn(tdeeConfig, inputs, LB);
    const reopened = initialCalcValues(
      tdeeConfig,
      buildCalcFacts({
        profile: null,
        logs: { weightKg: null, bodyFatPct: null, tape: {}, goal: null },
        saved: [{ ...tdee, inputs: typed }],
        now: NOW,
      }),
      LB,
    );
    expect(shownValue(field(tdeeConfig, 'weight'), Number(reopened.weight), LB)).toBe(177);
  });

  it('keeps an lb run in kg, so the water card reads the target it set', () => {
    const kept = { ...valuesIn(water, initialCalcValues(water, facts, LB), LB) };
    expect(kept.weight).toBeCloseTo(80, 2);
    const target = (inputs: Record<string, number | string>) =>
      waterTarget({ kept: inputs, weightKg: null, activity: null }).ml;
    expect(target(kept)).toBe(target(hydration.inputs as Record<string, number | string>));
  });

  it('keeps results no unit setting writes: kcal, % and litres', () => {
    for (const config of [tdeeConfig, bodyfat, water])
      for (const units of [KG, LB])
        expect(['kcal', '%', 'L']).toContain(
          config.compute(initialCalcValues(config, null, units), fmt, units)?.primaryUnit,
        );
  });
});
