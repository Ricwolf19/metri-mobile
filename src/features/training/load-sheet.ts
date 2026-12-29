import type { Equipment } from '@/db/schema';
import { formatNumber, parseDecimal } from '@/lib/numbers';
import type { Units } from '@/lib/storage';

import { ladderValues, rungOf, type Ladder, type StepJump } from './ladder';
import {
  inputCap,
  kgToUnit,
  loadFromSide,
  loadModesFor,
  MAX_PINS,
  snapPlate,
  stackLadder,
  stackPins,
  unitToKg,
  type LoadDetail,
  type LoadMode,
  type StackDetail,
} from './load';
import {
  barFor,
  barInUnit,
  barsFor,
  platesForSide,
  platesToSide,
  sideFromTotal,
  sideTextFromTotal,
  totalFromSide,
} from './plate-math';

/** A step change as typed: "from 50, every 10" (display unit). */
export type JumpText = { fromText: string; stepText: string };

const jumpsToText = (jumps: readonly StepJump[] | undefined): JumpText[] =>
  (jumps ?? []).map((j) => ({ fromText: String(j.from), stepText: String(j.step) }));

/** The typed step changes that say something; a half-typed row is skipped. */
export const parseJumpTexts = (texts: readonly JumpText[]): StepJump[] =>
  texts.flatMap((j) => {
    const from = parseDecimal(j.fromText);
    const step = parseDecimal(j.stepText);
    return from != null && step != null && step > 0 ? [{ from, step }] : [];
  });

type StackFields = Pick<LoadSheetValues, 'baseText' | 'incText' | 'jumps'>;

/**
 * The saved stack while the sheet's stack fields still read as it (`opened` is
 * what they were seeded with): its kg values stand. In the other unit those
 * fields show rounded numbers (a 5 kg plate reads 11.02 lb), and walking or
 * saving them drifted the pins off the real totals and moved the plate change.
 */
export const untouchedStack = (
  values: StackFields,
  opened: StackFields,
  saved: LoadDetail | null | undefined,
): StackDetail | null =>
  saved?.kind === 'machine' &&
  values.baseText === opened.baseText &&
  values.incText === opened.incText &&
  JSON.stringify(values.jumps) === JSON.stringify(opened.jumps)
    ? saved
    : null;

/** The pins the sheet's stack offers (display unit): the saved stack's own, else as typed. */
export const sheetPins = (
  values: StackFields,
  unit: Units,
  saved: StackDetail | null = null,
): number[] =>
  saved
    ? stackPins(saved, unit)
    : ladderValues(
        {
          start: parseDecimal(values.baseText) ?? 0,
          step: parseDecimal(values.incText) ?? 0,
          jumps: parseJumpTexts(values.jumps),
        },
        inputCap('total', unit),
        MAX_PINS,
      );

/** The dumbbell rack as typed in the sheet (display unit); step 0 while half typed. */
export const sheetRack = (
  values: Pick<LoadSheetValues, 'rackStartText' | 'rackStepText' | 'rackJumps'>,
): Ladder => ({
  start: parseDecimal(values.rackStartText) ?? 0,
  step: parseDecimal(values.rackStepText) ?? 0,
  jumps: parseJumpTexts(values.rackJumps),
});

/** The weight sheet's fields, every mode at once, in the DISPLAY unit. */
export type LoadSheetValues = {
  mode: LoadMode;
  // Barbell (and plate-loaded machine)
  barId: string;
  /** ONE side, display unit. */
  plates: number[];
  sledText: string;
  /** A plate machine: two horns (plates ×2) or one post (plates once). */
  sides: 1 | 2;
  // Machine stack
  baseText: string;
  incText: string;
  /** Where the plates change weight further down the stack. */
  jumps: JumpText[];
  step: number | null;
  // Dumbbell: ONE dumbbell, always — how many the set moves is the exercise's
  // (`defaultHands`), never a field.
  perHandText: string;
  /**
   * "Exact weight", typed instead of picked (display unit; ONE dumbbell in the
   * dumbbell mode): when it reads as a number it is what Apply logs, once.
   * Typing it clears the picks and a pick clears it — the two never disagree.
   */
  exactText: string;
  /** The gym's rack (a device setting), editable from here. */
  rackStartText: string;
  rackStepText: string;
  rackJumps: JumpText[];
  // None
  plainText: string;
  /**
   * A plain number's plates, counted once (a dip belt's, a vest's), display
   * unit, heaviest first: the picture of `plainText` when plates make it,
   * empty when they do not. Never a band's.
   */
  loosePlates: number[];
};

type SeedInput = {
  unit: Units;
  /** The row's current weight draft (display unit). */
  initialWeight: string;
  /** The row's own detail, else the exercise's last-used config (kg). */
  initialLoad: LoadDetail | null;
  equipment: Equipment | null;
  preferMode?: LoadMode;
  /** The dumbbell rack's ladder in the display unit (`dumbbellRack`). */
  rack: Ladder;
};

/**
 * The mode the sheet opens in. Known equipment locks it; a saved detail of
 * another kind (a custom exercise whose equipment changed) yields to it; where
 * several are offered the saved detail's kind wins, then the caller's
 * preference, then the first.
 */
export const sheetMode = (
  equipment: Equipment | null,
  initialLoad: LoadDetail | null,
  preferMode?: LoadMode,
): LoadMode => {
  const offered = loadModesFor(equipment, initialLoad);
  const saved = initialLoad?.kind;
  return saved && offered.includes(saved)
    ? saved
    : preferMode && offered.includes(preferMode)
      ? preferMode
      : offered[0];
};

/**
 * What the weight sheet opens on: the row's number in every mode at once, so
 * switching modes shows the same weight built another way. Pure, and the
 * sheet's baseline — Apply reports `changed` only when the fields left it.
 */
export const seedLoadSheet = ({
  unit,
  initialWeight,
  initialLoad,
  equipment,
  preferMode,
  rack,
}: SeedInput): LoadSheetValues => {
  const mode = sheetMode(equipment, initialLoad, preferMode);
  const row = parseDecimal(initialWeight);

  // Plates: the saved plates when the row still carries them, else the row's
  // total split over the saved (or default) bar onto the rack.
  const plateMachine = equipment === 'machine';
  const bar =
    (initialLoad?.kind === 'barbell' ? barFor(initialLoad.barKg, unit) : null) ?? barsFor(unit)[0];
  const sled = initialLoad?.kind === 'barbell' ? kgToUnit(initialLoad.barKg, unit) : 0;
  const sides = initialLoad?.kind === 'barbell' ? (initialLoad.sides ?? 2) : 2;
  const baseWeight = plateMachine ? sled : barInUnit(bar, unit);
  const savedPlates =
    initialLoad?.kind === 'barbell' ? initialLoad.platesKg.map((p) => snapPlate(p, unit)) : [];
  const savedTotal = totalFromSide(platesToSide(savedPlates), baseWeight, sides);
  const platesMatch = savedPlates.length > 0 && row != null && Math.abs(savedTotal - row) < 0.02;
  const plates = platesMatch
    ? savedPlates
    : (platesForSide(
        parseDecimal(sideTextFromTotal(initialWeight, baseWeight, sides)) ?? 0,
        unit,
      ) ?? []);

  // Stack: the saved base/increment and step changes, the row's number on its
  // pin — found among the saved stack's own pins, not the rounded fields'.
  const savedStack = initialLoad?.kind === 'machine' ? initialLoad : null;
  const stack = savedStack ? stackLadder(savedStack, unit) : null;

  return {
    mode,
    barId: bar.id,
    plates,
    sledText: sled > 0 ? String(sled) : '',
    sides,
    baseText: stack ? String(stack.start) : '',
    incText: stack && stack.step > 0 ? String(stack.step) : '',
    jumps: jumpsToText(stack?.jumps),
    step: savedStack ? rungOf(stackPins(savedStack, unit), row) : null,
    // Dumbbell: the row's number IS one dumbbell.
    perHandText: initialWeight,
    // Never seeded: picking stays the fast path, the field is the way out of it.
    exactText: '',
    rackStartText: String(rack.start),
    rackStepText: String(rack.step),
    rackJumps: jumpsToText(rack.jumps),
    plainText: initialWeight,
    loosePlates: platesOfTyped(initialWeight, unit),
  };
};

/* ── Exact weight ─────────────────────────────────────────────────────── */

/** The modes whose picks a typed number can stand in for. */
export type PickedMode = 'barbell' | 'machine' | 'dumbbell';

/**
 * Where the sheet offers "Exact weight" (owner): plates, a stack and dumbbells off a
 * rack are picked, and a load the picks cannot name (a total between pins, a
 * plate the rack does not list, a dumbbell the gym has once) needs a way in.
 * Null for a kettlebell and a plain number, which are typed already.
 */
export const exactMode = (mode: LoadMode, equipment: Equipment | null): PickedMode | null =>
  mode === 'barbell' || mode === 'machine' || (mode === 'dumbbell' && equipment === 'dumbbell')
    ? mode
    : null;

/** Where the field stops, like the mode's own input (`inputCap`): one dumbbell, or a total. */
export const exactCap = (mode: PickedMode, unit: Units): number =>
  inputCap(mode === 'dumbbell' ? 'perHand' : 'total', unit);

/** The text as the field keeps it: past the cap it stops at the cap, like every load input. */
export const capExactText = (text: string, mode: PickedMode, unit: Units): string => {
  const typed = parseDecimal(text);
  const cap = exactCap(mode, unit);
  return typed != null && typed > cap ? formatNumber(cap) : text;
};

/* ── A typed number ───────────────────────────────────────────────────── */

/**
 * Where the sheet's number is TYPED rather than picked: a plain number (the
 * load added to body weight, a band's rating, a kit nobody named) and a
 * kettlebell, whose sizes are no rack's — every mode `exactMode` leaves out.
 * Its field is the sheet's first and opens focused (owner's call,
 * 2026-12-01): the row's weight field never raises a keyboard itself, so here
 * the keyboard is the fast path, and the plates or the bells under it the
 * other way to the same number.
 */
export const typedMode = (mode: LoadMode, equipment: Equipment | null): boolean =>
  exactMode(mode, equipment) === null;

/** A plain number made of plates, counted once — a belt's, a vest's. Never a band's rating. */
export const loosePlatesOffered = (mode: LoadMode, equipment: Equipment | null): boolean =>
  mode === 'none' && equipment !== 'band';

/**
 * The plates a typed number is made of (display unit, heaviest first, split
 * greedily like a side), or none when no plates make it — what a plate
 * calculator shows for the weight typed.
 */
export const platesOfTyped = (text: string, unit: Units): number[] =>
  platesForSide(parseDecimal(text) ?? 0, unit) ?? [];

/** The number loose plates add up to, as the field writes it; empty with none on. */
export const typedFromPlates = (plates: readonly number[]): string =>
  plates.length ? formatNumber(platesToSide([...plates])) : '';

/** A typed number stops at its mode's cap, like every load input: one bell, or a total. */
export const capTypedText = (text: string, mode: LoadMode, unit: Units): string => {
  const typed = parseDecimal(text);
  const cap = inputCap(mode === 'dumbbell' ? 'perHand' : 'total', unit);
  return typed != null && typed > cap ? formatNumber(cap) : text;
};

/**
 * A typed weight as the row keeps it: machine text ("22.5" for a typed
 * "22,5"), empty when it reads as no number — the draft is never the
 * lifter's decimal style.
 */
export const machineText = (text: string): string => {
  const n = parseDecimal(text);
  return n == null ? '' : formatNumber(n);
};

/** The weight the field holds, or null while it reads as none (empty, zero, not a number). */
export const exactValue = (text: string): number | null => {
  const n = parseDecimal(text);
  return n != null && n > 0 ? n : null;
};

/**
 * How an exact weight is built (kg; null = a plain number): ONE dumbbell
 * counted by the exercise's hands, never added to the rack; a stack total that
 * IS one of its pins keeps the pin, any other has none; plates only when the
 * rack can build the total on the base — a total below the base, or one no
 * plates make, is the number alone. The number itself is logged as typed.
 */
export const exactLoad = (input: {
  mode: PickedMode;
  /** The typed weight, display unit (`exactValue`). */
  value: number;
  unit: Units;
  /** How many dumbbells a set moves (`exerciseHands`). */
  hands: 1 | 2;
  /** Plates: what they go on — its weight in the display unit, as stored, and its sides. */
  base?: { weight: number; kg: number; sides: 1 | 2 };
  /** Stack: its pins (display unit, the grid's own) and the stack they are; null undescribed. */
  stack?: { pins: readonly number[]; detail: StackDetail } | null;
}): LoadDetail | null => {
  const { mode, value, unit, hands, base, stack } = input;
  if (mode === 'dumbbell') return { kind: 'dumbbell', perHandKg: unitToKg(value, unit), hands };
  if (mode === 'machine') {
    const pin = stack ? rungOf(stack.pins, value) : null;
    return stack && pin != null ? { ...stack.detail, steps: pin } : null;
  }
  // A cent of slack: the base reads at two decimals in the field.
  if (!base || value < base.weight - 0.005) return null;
  return loadFromSide(sideFromTotal(value, base.weight, base.sides), base.kg, unit, base.sides);
};
