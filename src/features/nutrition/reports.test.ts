import { describe, expect, it } from 'vitest';

import type { Meal } from '@/db/schema';

import {
  macroSplit,
  nutrientRows,
  percentages,
  weekDays,
  weekReport,
  weekStartOf,
} from './reports';
import { marksByDate } from './day-marks';

const eaten = (date: string, meal: Meal, kcal: number, p = 0, c = 0, f = 0, fiber = 0) => ({
  date,
  meal,
  kcal,
  proteinG: p,
  carbsG: c,
  fatG: f,
  fiberG: fiber,
});

// 2026-11-30 is a Monday.
const MONDAY = '2026-11-30';

describe('weeks', () => {
  it('start on the Monday, whatever the day', () => {
    expect(weekStartOf('2026-11-30')).toBe(MONDAY);
    expect(weekStartOf('2026-12-03')).toBe(MONDAY);
    expect(weekStartOf('2026-12-06')).toBe(MONDAY); // Sunday closes it
    expect(weekStartOf('2026-12-07')).toBe('2026-12-07');
  });

  it('run Monday to Sunday, across a month', () => {
    expect(weekDays(MONDAY)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });
});

describe('percentages', () => {
  it('adds up to 100 where rounding each would not', () => {
    expect(percentages([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percentages([500, 700, 800, 0, 0])).toEqual([25, 35, 40, 0, 0]);
  });

  it('breaks an exact tie by order, whatever the float noise', () => {
    // 500 and 1,600 of 4,400 both leave .3636…: the earlier one takes the spare point.
    expect(percentages([500, 0, 1600, 0, 2300])).toEqual([12, 0, 36, 0, 52]);
  });

  it('stays at zero with nothing to share', () => {
    expect(percentages([0, 0])).toEqual([0, 0]);
  });
});

describe('weekReport', () => {
  const entries = [
    eaten('2026-11-30', 'breakfast', 500, 30, 60, 10),
    eaten('2026-11-30', 'dinner', 700, 50, 70, 20),
    eaten('2026-12-01', 'lunch', 800, 40, 90, 25),
    eaten('2026-12-01', 'other', 200, 25, 5, 3),
    // Outside the week.
    eaten('2026-12-07', 'lunch', 9999),
  ];

  it('averages over the LOGGED days only: an unlogged day is unknown, not zero', () => {
    const report = weekReport(entries, MONDAY);
    expect(report.days).toHaveLength(7);
    expect(report.days.map((d) => d.logged)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(report.daysLogged).toBe(2);
    expect(report.total.kcal).toBe(2200);
    expect(report.average?.kcal).toBe(1100);
  });

  it('splits the calories by meal, Other included, the percents adding to 100', () => {
    const { meals } = weekReport(entries, MONDAY);
    expect(meals.map((m) => m.meal)).toEqual(['breakfast', 'lunch', 'dinner', 'snack', 'other']);
    expect(meals.map((m) => m.avgKcal)).toEqual([250, 400, 350, 0, 100]);
    expect(meals.map((m) => m.percent).reduce((s, p) => s + p, 0)).toBe(100);
    expect(meals.find((m) => m.meal === 'lunch')?.percent).toBe(36);
  });

  // Stored text: a newer build's meal — or one named like an object's own key — was still eaten.
  it('counts a meal it does not know under Other', () => {
    const odd = [
      eaten(MONDAY, 'brunch' as Meal, 300),
      eaten(MONDAY, 'constructor' as Meal, 200),
      eaten(MONDAY, 'lunch', 500),
    ];
    const { meals } = weekReport(odd, MONDAY);
    expect(meals.find((m) => m.meal === 'other')?.avgKcal).toBe(500);
    expect(meals.map((m) => m.percent)).toEqual([0, 50, 0, 0, 50]);
  });

  // A copy lands up to a month ahead: a day after today is planned, not eaten, as the streak
  // reads it — it never joins the average, the goal's days or the split.
  it('leaves the days after today out, however much is copied onto them', () => {
    const planned = [...entries, eaten('2026-12-03', 'snack', 3000)];
    const report = weekReport(planned, MONDAY, '2026-12-02');
    expect(report.days.map((d) => d.logged)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(report.average?.kcal).toBe(1100);
    expect(report.meals.find((m) => m.meal === 'snack')?.avgKcal).toBe(0);
    // Today itself counts once anything is on it.
    expect(weekReport(planned, MONDAY, '2026-12-03').daysLogged).toBe(3);
  });

  it('reports an empty week as nothing logged, with no average', () => {
    const report = weekReport([], MONDAY);
    expect(report.daysLogged).toBe(0);
    expect(report.average).toBeNull();
    expect(report.meals.every((m) => m.percent === 0)).toBe(true);
  });

  // Owner's call, 2026-12-10: an unknown day enters no metric, a fast is a real day of 0.
  it('leaves a day marked unknown out, counts a fast as 0, and says how many are unknown', () => {
    const marks = marksByDate([
      { date: '2026-12-01', kind: 'food', status: 'unknown' },
      { date: '2026-12-02', kind: 'food', status: 'fasted' },
    ]);
    const report = weekReport(entries, MONDAY, '2026-12-04', marks);
    expect(report.days.map((d) => d.state)).toEqual([
      'logged',
      'unknown',
      'fasted',
      'unlogged',
      'open',
      'ahead',
      'ahead',
    ]);
    // Monday's 1,200 and the fast's 0 over two days; Tuesday's 1,000 kept in the diary only.
    expect(report.daysLogged).toBe(2);
    expect(report.average?.kcal).toBe(600);
    expect(report.days[1].totals.kcal).toBe(0);
    // Tuesday marked, Thursday with nothing; today is not over and the weekend is ahead.
    expect(report.daysUnknown).toBe(2);
  });
});

describe('macroSplit', () => {
  it('weighs each macro by its energy', () => {
    // 100 g protein = 400, 200 g carbs = 800, 44.4 g fat ≈ 400 kcal.
    expect(macroSplit({ proteinG: 100, carbsG: 200, fatG: 44.4 })).toEqual([25, 50, 25]);
  });

  it('is all zeros for a day without macros', () => {
    expect(macroSplit({ proteinG: 0, carbsG: 0, fatG: 0 })).toEqual([0, 0, 0]);
  });
});

describe('nutrientRows', () => {
  const report = weekReport(
    [
      eaten('2026-11-30', 'lunch', 2100, 150, 220, 70, 20),
      eaten('2026-12-01', 'lunch', 2400, 170, 260, 80, 30),
    ],
    MONDAY,
  );
  const targets = { kcal: 2200, proteinG: 160, carbsG: 240, fatG: 70 };

  it('holds the logged days against the goal for those same days', () => {
    const rows = nutrientRows(report, targets);
    expect(rows.map((r) => r.key)).toEqual(['kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG']);
    expect(rows[0]).toEqual({ key: 'kcal', total: 4500, goal: 4400, diff: 100 });
    expect(rows[1]).toEqual({ key: 'proteinG', total: 320, goal: 320, diff: 0 });
    expect(rows[3]).toEqual({ key: 'fatG', total: 150, goal: 140, diff: 10 });
  });

  it('sets fiber at 14 g per 1,000 kcal of the target', () => {
    // 2,200 kcal → 30.8 g a day, two days logged.
    expect(nutrientRows(report, targets)[4]).toEqual({
      key: 'fiberG',
      total: 50,
      goal: 62,
      diff: -12,
    });
  });

  it('shows the totals alone without a phase', () => {
    const rows = nutrientRows(report, null);
    expect(rows.every((r) => r.goal === null && r.diff === null)).toBe(true);
    expect(rows[0].total).toBe(4500);
  });
});
