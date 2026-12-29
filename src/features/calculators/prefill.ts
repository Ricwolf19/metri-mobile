import { type CalcUnits, metricValue, scaleOf, shownValue } from './measures';
import type { CalcConfig, CalcField, CalcId, CalcValues } from './types';

/**
 * What the app knows about the lifter, in calculator units (kg, cm, %, kcal,
 * years), assembled by `buildCalcFacts` (`facts.ts`) from the profile, the
 * latest body logs and the calculations they kept. Every fact is null when
 * unknown. Same shape as metrifitness.com's `CalcFacts` (minus its units
 * preference: the app reads its own settings, `CalcUnits`), so both apps open a
 * calculator on the same numbers.
 */
export type CalcFacts = {
  sex: string | null;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPct: number | null;
  activity: string | null;
  /** Calculator formula id (`mifflin` | `harris` | `katch`). */
  bmrFormula: string | null;
  maintenanceKcal: number | null;
  restingHr: number | null;
  waistCm: number | null;
  neckCm: number | null;
  hipsCm: number | null;
  /** The active phase, when it maps onto a calculator goal. */
  goal: string | null;
  targetWeightKg: number | null;
  rateKgPerWeek: number | null;
};

export type FactKey = keyof CalcFacts;

/**
 * Which fact seeds which input, per calculator — metrifitness.com's `PREFILL`, 1:1.
 * Centralised so it's easy to audit what a field means: a calculator's
 * `weight` maps to body weight only when that's what it is. 1RM/plate
 * `weight`/`target` are *lifted* loads and `calsburned.activity` is an
 * exercise, so they're deliberately absent.
 */
export const PREFILL: Partial<Record<CalcId, Record<string, FactKey>>> = {
  tdee: {
    sex: 'sex',
    age: 'age',
    height: 'heightCm',
    weight: 'weightKg',
    bodyFat: 'bodyFatPct',
    activity: 'activity',
    formula: 'bmrFormula',
  },
  macros: { calories: 'maintenanceKcal', weight: 'weightKg', goal: 'goal', bodyFat: 'bodyFatPct' },
  deficit: { current: 'weightKg', goal: 'targetWeightKg', rate: 'rateKgPerWeek' },
  protein: { weight: 'weightKg', goal: 'goal' },
  calsburned: { weight: 'weightKg' },
  bodyfat: { sex: 'sex', height: 'heightCm', neck: 'neckCm', waist: 'waistCm', hip: 'hipsCm' },
  bmi: { height: 'heightCm', weight: 'weightKg' },
  ffmi: { sex: 'sex', weight: 'weightKg', height: 'heightCm', bodyFat: 'bodyFatPct' },
  idealweight: { sex: 'sex', height: 'heightCm' },
  leanmass: { sex: 'sex', weight: 'weightKg', height: 'heightCm', bodyFat: 'bodyFatPct' },
  whtr: { waist: 'waistCm', height: 'heightCm' },
  water: { weight: 'weightKg', activity: 'activity' },
  heartrate: { age: 'age', resting: 'restingHr' },
  wilks: { sex: 'sex', bodyweight: 'weightKg' },
};

/**
 * The precision a number field commits at (`RangeField` rounds to 0.01). The
 * web snaps a fact to the field's step because its sliders live on that grid;
 * the app's field takes any value in range (only its slider snaps), so a tape
 * of 71.3 cm stays 71.3 — snapping it to a step would make this calculator
 * disagree with the check-in's Navy estimate (C1).
 */
const toFieldPrecision = (value: number) => Math.round(value * 100) / 100;

/** The value a fact seeds, in kg or cm, or null when the field would refuse it. */
const seedOf = (field: CalcField, fact: number | string, units: CalcUnits) => {
  if (field.kind === 'select') return field.options.some((o) => o.value === fact) ? fact : null;
  if (typeof fact !== 'number' || !Number.isFinite(fact)) return null;
  // Judged as the field shows it: 80 kg opens an lb field on 176.37.
  const scale = scaleOf(field, units);
  const shown = toFieldPrecision(shownValue(field, fact, units));
  if (shown < scale.min || shown > scale.max) return null;
  // In lb or inches the field never shows the number the maths reads, so it holds
  // the fact itself. Taken back from the inch field's cent, a 30 cm neck and a
  // 74.8 cm waist read 14.7 % where the check-in said 14.6 (C1); rounded to the
  // kg's cent, a run kept from 177 lb reopened on 177.01.
  return scale.unit === 'lb' || scale.unit === 'in' ? fact : shown;
};

/**
 * Fields that seed together or not at all — metrifitness.com's `SEED_TOGETHER`, 1:1.
 * A phase's end weight only means something at its own pace: when the rate
 * field refuses that pace (a bulk slower than its 0.1 kg or 0.25 lb minimum),
 * the end weight must not land beside the field's default pace and quote a
 * made-up surplus (0.07 kg a week read as ~550 kcal a day for a ~77 kcal bulk).
 */
const SEED_TOGETHER: Partial<Record<CalcId, readonly (readonly string[])[]>> = {
  deficit: [['goal', 'rate']],
};

/** Seed `values` (metric) from the lifter's facts (metric too). A fact only
 * lands when the field would accept it — inside its range in the lifter's unit,
 * or one of its options — so a prefill never opens a calculator on a value its
 * own input would refuse; and the fields of a `SEED_TOGETHER` group land only
 * when every one of them does. `filled` names every field a fact landed in, in
 * the calculator's order, so the screen marks exactly those (never guessing
 * from the values): one the fact left as it was counts too — a profile's `male`
 * on a `male` default is still the lifter's. `changed` says whether any value
 * moved (metrifitness.com's flag). */
export const applyFactsToValues = (
  config: CalcConfig,
  values: CalcValues,
  facts: CalcFacts,
  units: CalcUnits,
): { values: CalcValues; changed: boolean; filled: string[] } => {
  const map = PREFILL[config.id];
  if (!map) return { values, changed: false, filled: [] };

  const seeds = new Map<string, number | string>();
  for (const field of config.fields) {
    const key = map[field.name];
    const fact = key ? facts[key] : null;
    if (fact === null || fact === undefined) continue;
    const value = seedOf(field, fact, units);
    if (value !== null) seeds.set(field.name, value);
  }
  const held = new Set(
    (SEED_TOGETHER[config.id] ?? []).filter((group) => !group.every((n) => seeds.has(n))).flat(),
  );

  const next = { ...values };
  let changed = false;
  const filled: string[] = [];
  for (const field of config.fields) {
    const value = seeds.get(field.name);
    if (value === undefined || held.has(field.name)) continue;
    filled.push(field.name);
    if (next[field.name] === value) continue;
    next[field.name] = value;
    changed = true;
  }
  return { values: next, changed, filled };
};

/** The field defaults in the lifter's units, in kg and cm. A unit select
 * (`gymUnit`) starts unpicked, so it reads the gym's unit (`valuesIn`). */
export const defaultCalcValues = (config: CalcConfig, units: CalcUnits): CalcValues => {
  const defaults: CalcValues = {};
  for (const f of config.fields) {
    if (f.kind === 'number') defaults[f.name] = metricValue(f, scaleOf(f, units).default, units);
    else if (!f.gymUnit) defaults[f.name] = f.default;
  }
  return defaults;
};

/** What a calculator opens on (owner: the lifter's own numbers, and it says so): the
 * defaults in the lifter's units, then whatever the facts fill in — all in kg and
 * cm — and which fields they filled. Read once, when the calculator opens: every
 * value stays editable and nothing re-seeds under the lifter's edits. */
export const seedCalcValues = (
  config: CalcConfig,
  facts: CalcFacts | null,
  units: CalcUnits,
): { values: CalcValues; filled: string[] } => {
  const defaults = defaultCalcValues(config, units);
  if (!facts) return { values: defaults, filled: [] };
  const { values, filled } = applyFactsToValues(config, defaults, facts, units);
  return { values, filled };
};

/** `seedCalcValues`' values alone. */
export const initialCalcValues = (
  config: CalcConfig,
  facts: CalcFacts | null,
  units: CalcUnits,
): CalcValues => seedCalcValues(config, facts, units).values;

/** "Use defaults": the named fields (the ones still holding what the facts filled)
 * back on the calculator's defaults in the lifter's units, every other value — the
 * lifter's own edits — kept. Touches nothing stored. */
export const withDefaults = (
  config: CalcConfig,
  values: CalcValues,
  fields: readonly string[],
  units: CalcUnits,
): CalcValues => {
  const defaults = defaultCalcValues(config, units);
  const next = { ...values };
  for (const name of fields) if (name in defaults) next[name] = defaults[name];
  return next;
};
