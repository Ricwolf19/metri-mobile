import { CM_PER_IN, type LengthUnit, lengthUnitFor } from '@/features/body/units';
import type { Units } from '@/lib/storage';

import { KG_PER_LB } from './math';
import { round } from './math/shared';
import type { CalcConfig, CalcValues, NumberField, Scale } from './types';

/**
 * The calculators follow the lifter's units (owner's call, 2026-12-01). Two
 * settings, as everywhere (docs/ui.md "Two units"): the body's — the app-wide
 * `settings.units`, kg with cm or lb with inches, the pairing the check-in's tape
 * already makes (`lengthUnitFor`) — and the gym's (`settings.equipmentUnits`),
 * for a weight lifted on the bar.
 *
 * Only the edges convert. A calculator holds its values in kg and cm, the
 * maths (metrifitness.com's, 1:1) reads them as they are and every reader of a kept
 * run expects them; a field writes its value in the lifter's unit and turns
 * what is typed back to metric.
 */
export type CalcUnits = { body: Units; equipment: Units };

/** What a number measures: a body weight, a length on the body, a load on the bar. */
export type Measure = 'bodyWeight' | 'length' | 'load';

type MeasureUnit = Units | LengthUnit;

/** The unit `measure` is written in under these settings. */
const unitOf = (measure: Measure, units: CalcUnits): MeasureUnit =>
  measure === 'length'
    ? lengthUnitFor(units.body)
    : measure === 'load'
      ? units.equipment
      : units.body;

/** How many kg (or cm) one of each unit is: the pound is the exact legal one. */
const SIZE: Record<MeasureUnit, number> = { kg: 1, cm: 1, lb: KG_PER_LB, in: CM_PER_IN };

/** A metric amount (kg, cm) in `unit`, unrounded. */
const fromMetric = (metric: number, unit: MeasureUnit): number => metric / SIZE[unit];

/** A metric amount as a field shows it: in `unit`, to the cent `RangeField` commits at. */
export const asShown = (metric: number, unit: MeasureUnit): number =>
  Math.round(fromMetric(metric, unit) * 100) / 100;

/** A weight the maths gave in kg, written in `unit` to the tenth, where the maths rounds kg. */
export const weightIn = (kg: number, unit: Units): number => round(fromMetric(kg, unit));

/** A number field as the lifter's units show it: its unit, range, step, default and chips. */
export const scaleOf = (field: NumberField, units: CalcUnits): Scale & { unit?: string } => {
  if (!field.measure) return field;
  const unit = unitOf(field.measure.of, units);
  return unit === 'lb' || unit === 'in' ? { ...field.measure.imperial, unit } : { ...field, unit };
};

/** The number a field shows for the metric value it holds, to the cent. */
export const shownValue = (field: NumberField, metric: number, units: CalcUnits): number =>
  field.measure ? asShown(metric, unitOf(field.measure.of, units)) : metric;

/** A number the field shows, back to what the maths reads (kg, cm), unrounded. */
export const metricValue = (field: NumberField, shown: number, units: CalcUnits): number =>
  field.measure ? shown * SIZE[unitOf(field.measure.of, units)] : shown;

/**
 * The values a calculator reads now, still in kg and cm. A unit switch while it
 * is open converts nothing that was typed — the same body, the same bar, only
 * written in the other unit — but each measure is held inside its field's range
 * in the unit now shown (350 kg is 771.6 lb, off the end of the lb slider's 770),
 * and a unit select the lifter never picked reads the gym's unit. Derived
 * on every render, never written back, so switching back finds every number as
 * it was.
 */
export const valuesIn = (config: CalcConfig, values: CalcValues, units: CalcUnits): CalcValues => {
  const out: CalcValues = { ...values };
  for (const field of config.fields) {
    if (field.kind === 'select') {
      if (field.gymUnit && !field.options.some((o) => o.value === out[field.name]))
        out[field.name] = units.equipment;
      continue;
    }
    const value = Number(out[field.name]);
    if (!field.measure || !Number.isFinite(value)) continue;
    const { min, max } = scaleOf(field, units);
    out[field.name] = Math.min(
      metricValue(field, max, units),
      Math.max(metricValue(field, min, units), value),
    );
  }
  return out;
};
