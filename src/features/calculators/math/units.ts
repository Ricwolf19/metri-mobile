/**
 * Unit conversions — pure, no framework deps. Unlike the other calculation
 * modules (which take metric and let callers handle display units), these are
 * the conversion itself, so both directions are first-class. Mirrors metrifitness.com's
 * `lib/calculations/units.ts`.
 */
import { round } from './shared';

/** International avoirdupois pound — exact by definition (1959 agreement). */
export const KG_PER_LB = 0.45359237;

export const lbToKg = (lb: number): number =>
  lb > 0 && Number.isFinite(lb) ? round(lb * KG_PER_LB, 2) : 0;

export const kgToLb = (kg: number): number =>
  kg > 0 && Number.isFinite(kg) ? round(kg / KG_PER_LB, 2) : 0;

/**
 * Kitchen and gym amounts: mass and volume, each unit by its exact legal
 * definition (the 1959 pound and ounce, the US customary fluid ounce, cup,
 * tablespoon and teaspoon). metrifitness.com's `AMOUNT_UNITS`, 1:1.
 */
export const AMOUNT_UNITS = {
  kg: { dimension: 'mass', base: 1000 },
  g: { dimension: 'mass', base: 1 },
  lb: { dimension: 'mass', base: KG_PER_LB * 1000 },
  oz: { dimension: 'mass', base: (KG_PER_LB * 1000) / 16 },
  l: { dimension: 'volume', base: 1000 },
  ml: { dimension: 'volume', base: 1 },
  floz: { dimension: 'volume', base: 29.5735295625 },
  cup: { dimension: 'volume', base: 236.5882365 },
  tbsp: { dimension: 'volume', base: 14.78676478125 },
  tsp: { dimension: 'volume', base: 4.92892159375 },
} as const satisfies Record<string, { dimension: 'mass' | 'volume'; base: number }>;

export type AmountUnit = keyof typeof AMOUNT_UNITS;

/** Whether converting between the two units crosses mass and volume, which
 * only water's density (1 g per mL) bridges. */
export const crossesDimension = (from: AmountUnit, to: AmountUnit): boolean =>
  AMOUNT_UNITS[from].dimension !== AMOUNT_UNITS[to].dimension;

/** `value` of `from` in `to`, unrounded. Mass and volume meet at water's
 * density (grams = millilitres), so callers say so when they cross. */
export const convertAmount = (value: number, from: AmountUnit, to: AmountUnit): number =>
  value > 0 && Number.isFinite(value)
    ? (value * AMOUNT_UNITS[from].base) / AMOUNT_UNITS[to].base
    : 0;
