import { describe, expect, it } from 'vitest';

import type { TFunction } from '@/i18n';
import { en } from '@/i18n/en';
import { interpolate } from '@/i18n/interpolate';

import { nutrientRows, weekReport, type Targets } from './reports';
import { judge, judgeDay, judgeRows, statusText, tenseOf } from './status';

const TARGETS: Targets = { kcal: 2200, proteinG: 180, carbsG: 230, fatG: 70 };

describe('judge', () => {
  // Owner's call, 2026-12-10: ±10 % good, 10–20 % caution, past 20 % alert.
  it.each([
    [2200, 'good', 'over', 0],
    [2420, 'good', 'over', 10],
    [1980, 'good', 'under', 10],
    // The level follows the whole percent written beside it.
    [2430, 'good', 'over', 10],
    [2431, 'caution', 'over', 11],
    [1969, 'caution', 'under', 11],
    [2640, 'caution', 'over', 20],
    [1760, 'caution', 'under', 20],
    [2651, 'alert', 'over', 21],
    [1749, 'alert', 'under', 21],
    [3300, 'alert', 'over', 50],
    [1100, 'alert', 'under', 50],
  ] as const)('reads %s kcal of 2,200 on a past day as %s, %s by %s%%', (v, level, dir, pct) => {
    expect(judge(v, 2200, 'past')).toEqual({ level, direction: dir, percent: pct });
  });

  // Today is still being eaten: short is not a deficiency until the day is over.
  it('flags only an excess today', () => {
    expect(judge(1000, 2200, 'today')).toBeNull();
    expect(judge(1700, 2200, 'today')).toBeNull();
    expect(judge(2000, 2200, 'today')).toEqual({ level: 'good', direction: 'under', percent: 9 });
    expect(judge(2500, 2200, 'today')).toEqual({
      level: 'caution',
      direction: 'over',
      percent: 14,
    });
    expect(judge(2900, 2200, 'today')?.level).toBe('alert');
  });

  it('never judges a day ahead: it is planned, not eaten', () => {
    expect(judge(5000, 2200, 'future')).toBeNull();
    expect(judge(0, 2200, 'future')).toBeNull();
  });

  it('judges nothing without a target', () => {
    expect(judge(1500, null, 'past')).toBeNull();
    expect(judge(1500, undefined, 'past')).toBeNull();
    expect(judge(1500, 0, 'past')).toBeNull();
  });

  it('reads a floor as a minimum: anything over it is good', () => {
    expect(judge(60, 30, 'past', { floor: true })).toEqual({
      level: 'good',
      direction: 'over',
      percent: 100,
    });
    expect(judge(25, 30, 'past', { floor: true })?.level).toBe('caution');
    expect(judge(10, 30, 'past', { floor: true })?.level).toBe('alert');
    expect(judge(10, 30, 'today', { floor: true })).toBeNull();
  });
});

describe('tenseOf', () => {
  it('places a day against today', () => {
    expect(tenseOf('2026-12-09', '2026-12-10')).toBe('past');
    expect(tenseOf('2026-12-10', '2026-12-10')).toBe('today');
    expect(tenseOf('2026-12-11', '2026-12-10')).toBe('future');
  });
});

describe('judgeDay', () => {
  const day = { kcal: 2300, proteinG: 120, carbsG: 330, fatG: 70, fiberG: 35 };

  it('judges the calories, each macro and fiber against the phase', () => {
    const s = judgeDay(day, TARGETS, 'past', true);
    expect(s.kcal).toEqual({ level: 'good', direction: 'over', percent: 5 });
    // Protein short of its target: a deficiency.
    expect(s.proteinG).toEqual({ level: 'alert', direction: 'under', percent: 33 });
    // Carbs well over: an excess.
    expect(s.carbsG).toEqual({ level: 'alert', direction: 'over', percent: 43 });
    expect(s.fatG?.level).toBe('good');
    // Fiber's floor is 14 g per 1,000 kcal of the target: 30.8 g, and 35 is past it.
    expect(s.fiberG?.level).toBe('good');
  });

  it('flags only the excess today', () => {
    const s = judgeDay(day, TARGETS, 'today', true);
    expect(s.proteinG).toBeNull();
    expect(s.carbsG?.level).toBe('alert');
  });

  it('judges nothing on a past day with nothing logged, a day ahead, or without a phase', () => {
    const empty = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
    expect(Object.values(judgeDay(empty, TARGETS, 'past', false))).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(Object.values(judgeDay(day, TARGETS, 'future', true)).every((s) => s === null)).toBe(
      true,
    );
    expect(Object.values(judgeDay(day, null, 'past', true)).every((s) => s === null)).toBe(true);
  });
});

describe('judgeRows', () => {
  const entry = (date: string, kcal: number, proteinG: number) => ({
    date,
    meal: 'lunch' as const,
    kcal,
    proteinG,
    carbsG: 230,
    fatG: 70,
    fiberG: 31,
  });

  it("judges the week's totals against the goal for the days logged", () => {
    const report = weekReport(
      [entry('2026-11-30', 2200, 100), entry('2026-12-01', 2200, 100)],
      '2026-11-30',
      '2026-12-10',
    );
    const s = judgeRows(nutrientRows(report, TARGETS), false);
    expect(s.kcal?.level).toBe('good');
    // 200 of 360 g of protein: well short.
    expect(s.proteinG).toEqual({ level: 'alert', direction: 'under', percent: 44 });
  });

  // While today is one of the days logged, the week is still being eaten.
  it('flags only an excess while the week holds today', () => {
    const report = weekReport(
      [entry('2026-12-07', 2200, 100), entry('2026-12-08', 4000, 300)],
      '2026-12-07',
      '2026-12-08',
    );
    const s = judgeRows(nutrientRows(report, TARGETS), true);
    expect(s.kcal?.direction).toBe('over');
    expect(s.kcal?.level).toBe('alert');
    expect(s.carbsG?.level).toBe('good');
    const short = weekReport([entry('2026-12-08', 900, 20)], '2026-12-07', '2026-12-08');
    expect(judgeRows(nutrientRows(short, TARGETS), true).proteinG).toBeNull();
  });
});

// Colour is never the only signal: every status is said in words beside it.
describe('statusText', () => {
  const t: TFunction = (key, vars) => interpolate(en[key], vars, 'comma-point');

  it('says the level and its side, the percent only when asked', () => {
    expect(statusText(t, { level: 'good', direction: 'under', percent: 4 })).toBe('On target');
    expect(statusText(t, { level: 'caution', direction: 'over', percent: 12 })).toBe('A bit over');
    expect(
      statusText(t, { level: 'alert', direction: 'under', percent: 33 }, { percent: true }),
    ).toBe('Well under · 33%');
  });

  it('never puts a percent on "On target"', () => {
    expect(statusText(t, { level: 'good', direction: 'over', percent: 9 }, { percent: true })).toBe(
      'On target',
    );
  });
});
