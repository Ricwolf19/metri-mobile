import { describe, expect, it } from 'vitest';

import { lbToKg } from '@/features/bmr/calc';

import {
  bumpValue,
  nextSetPrefill,
  prefillEnabled,
  previousSetFor,
  weightDraft,
  weightText,
} from './set-prefill';

const CP = 'comma-point';

describe('bumpValue', () => {
  it('adds the step without rounding to a plate increment', () => {
    expect(bumpValue(60, 2.5)).toBe('62.5');
    expect(bumpValue(0, 1.25)).toBe('1.25');
  });

  it('keeps typed decimals exactly (no silent 1-decimal rounding)', () => {
    expect(bumpValue(12.34, 0)).toBe('12.34');
    expect(bumpValue(100, -2.25)).toBe('97.75');
  });

  it('clamps at zero instead of going negative', () => {
    expect(bumpValue(1, -5)).toBe('0');
  });

  it('guards against float artifacts', () => {
    expect(bumpValue(0.1, 0.2)).toBe('0.3');
  });
});

describe('weightText', () => {
  it('keeps kg as-is with decimals', () => {
    expect(weightText(62.5, 'kg', CP)).toBe('62.5');
  });

  it('converts to lb at the nearest half: the number that goes on the bar', () => {
    // 60 kg = 132.28 lb → 132.5.
    expect(weightText(60, 'lb', CP)).toBe('132.5');
  });

  it('keeps a kg quarter: a side snaps to 0.25 and one post carries a 1.25 plate', () => {
    expect(weightText(22.75, 'kg', CP)).toBe('22.75');
    expect(weightText(21.25, 'kg', CP)).toBe('21.25');
  });

  it('keeps a typed two-decimal weight exactly as typed, in either unit', () => {
    // The sheet's exact 13.37 kg read 13.25 (the quarter), and the next set
    // prefilled 13.25. A 22.8 typed in kg is the lifter's number too: it used to
    // read 22.75.
    expect(weightText(13.37, 'kg', CP)).toBe('13.37');
    expect(weightText(22.8, 'kg', CP)).toBe('22.8');
    // Typed in lb, stored in kg: it reads back as typed, never at the half.
    expect(weightText(lbToKg(30), 'lb', CP)).toBe('30');
    expect(weightText(lbToKg(13.37), 'lb', CP)).toBe('13.37');
  });

  it('rounds only a value converted from the other unit, or past two decimals', () => {
    // 50 lb read in kg is 22.68 → the quarter.
    expect(weightText(lbToKg(50), 'kg', CP)).toBe('22.75');
    // A three-decimal kg total (a lb bar and plates, summed in kg) → the quarter.
    expect(weightText(61.235, 'kg', CP)).toBe('61.25');
  });

  it("writes the lifter's number style; the draft stays machine text", () => {
    // 500 kg = 1102.31 lb → 1102.5.
    expect(weightText(500, 'lb', CP)).toBe('1,102.5');
    expect(weightText(500, 'lb', 'point-comma')).toBe('1.102,5');
    expect(weightText(13.37, 'kg', 'space-comma')).toBe('13,37');
    expect(weightDraft(500, 'lb')).toBe('1102.5');
    expect(weightDraft(13.37, 'kg')).toBe('13.37');
  });
});

describe('nextSetPrefill', () => {
  const previous = [
    { weightKg: 80, reps: 10 },
    {
      weightKg: 77.5,
      reps: 9,
      load: { kind: 'barbell' as const, barKg: 20, platesKg: [25, 2.5, 1.25] },
    },
    { weightKg: 75, reps: 8 },
  ];
  const plates = { kind: 'barbell' as const, barKg: 20, platesKg: [25, 25] };

  it('seeds set 1 from set 1 of the previous session, weight AND reps', () => {
    const fill = nextSetPrefill({
      index: 0,
      planReps: 12,
      prevPlanReps: undefined,
      previous,
      logged: [],
    });
    expect(fill).toEqual({ weightKg: 80, reps: 10, load: null });
  });

  it('seeds every later set from the set just logged here, extra rep and plates included', () => {
    const fill = nextSetPrefill({
      index: 1,
      planReps: 12,
      prevPlanReps: 12,
      previous,
      logged: [{ weightKg: 82.5, reps: 13, load: plates }],
    });
    expect(fill).toEqual({ weightKg: 82.5, reps: 13, load: plates });
  });

  it('takes the plan reps on a pyramid step (8-6-4) but keeps the weight just logged', () => {
    const fill = nextSetPrefill({
      index: 1,
      planReps: 6,
      prevPlanReps: 8,
      previous,
      logged: [{ weightKg: 100, reps: 8, load: null }],
    });
    expect(fill).toEqual({ weightKg: 100, reps: 6, load: null });
  });

  it("falls back to the previous session's same set, then its last, with nothing logged", () => {
    expect(
      nextSetPrefill({
        index: 1,
        planReps: 12,
        prevPlanReps: 12,
        previous,
        logged: [],
      }),
    ).toEqual({ weightKg: 77.5, reps: 9, load: previous[1].load });
    expect(
      nextSetPrefill({
        index: 5,
        planReps: 12,
        prevPlanReps: 12,
        previous,
        logged: [],
      }),
    ).toMatchObject({ weightKg: 75, reps: 8 });
  });

  it('with no history opens on the plan reps and no weight', () => {
    expect(
      nextSetPrefill({
        index: 0,
        planReps: 5,
        prevPlanReps: undefined,
        previous: [],
        logged: [],
      }),
    ).toEqual({ weightKg: null, reps: 5, load: null });
    expect(
      nextSetPrefill({
        index: 0,
        planReps: undefined,
        prevPlanReps: undefined,
        previous: [],
        logged: [],
      }),
    ).toEqual({ weightKg: null, reps: 8, load: null });
  });
});

describe('previousSetFor', () => {
  const previous = [
    { weightKg: 80, reps: 10 },
    { weightKg: 75, reps: 8 },
  ];

  it('is the same ordinal, else the last set, else nothing', () => {
    expect(previousSetFor(previous, 0)).toBe(previous[0]);
    expect(previousSetFor(previous, 7)).toBe(previous[1]);
    expect(previousSetFor([], 0)).toBeNull();
  });
});

describe('prefillEnabled', () => {
  // Beginners learn by filling every set themselves: Foundations, and the 3- and
  // 4-day home plans, its home counterparts (owner's call, 2026-12-01).
  it('starts off on the beginner presets and on everywhere else', () => {
    expect(prefillEnabled(null, 'metri-foundations')).toBe(false);
    expect(prefillEnabled(null, 'metri-home-3')).toBe(false);
    expect(prefillEnabled(null, 'metri-home-4')).toBe(false);
    expect(prefillEnabled(null, 'metri-home-5')).toBe(true);
    expect(prefillEnabled(null, 'metri-progression')).toBe(true);
    expect(prefillEnabled(null, 'custom-program-id')).toBe(true);
    expect(prefillEnabled(null, null)).toBe(true);
  });

  it("the lifter's own choice wins over the automatic default", () => {
    expect(prefillEnabled(true, 'metri-foundations')).toBe(true);
    expect(prefillEnabled(false, 'metri-progression')).toBe(false);
  });
});
