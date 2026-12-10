import { describe, expect, it } from 'vitest';

import { reviewCopy, type ImportReview } from '@/features/plan/import-review';
import type { TFunction } from '@/i18n';
import { en } from '@/i18n/en';
import { interpolate } from '@/i18n/interpolate';
import type { NumberStyle } from '@/lib/number-format';

import type { FileFood, FoodEntry, FoodFile, FoodImportPlan } from './food-import';
import { foodReviewPlan } from './food-import-copy';

/** The English copy in `style`, with dates bracketed so a test sees which key was named. */
const copyIn = (style: NumberStyle) => {
  const t: TFunction = (key, vars) => interpolate(en[key], vars, style);
  return { t, dateKey: (key: string) => `[${key}]`, style };
};

const entry = (date: string): FoodEntry => ({
  row: 2,
  date,
  meal: 'lunch',
  name: 'Rice',
  grams: 150,
  kcal: 195,
  proteinG: 4.1,
  carbsG: 42.3,
  fatG: 0.4,
  fiberG: 0.6,
  foodId: null,
});
const BAR: FileFood = {
  id: 'f',
  name: 'Bar',
  kcal: 380,
  proteinG: 30,
  carbsG: 40,
  fatG: 10,
  fiberG: 0,
  servingG: 60,
};

const file = (over: Partial<FoodFile> = {}): FoodFile => ({
  entries: [],
  invalidRows: [],
  foods: [],
  water: [],
  recipes: [],
  meals: [],
  favorites: [],
  ...over,
});
const plan = (over: Partial<FoodImportPlan> = {}): FoodImportPlan => ({
  entries: [],
  skipped: 0,
  foods: [],
  water: [],
  waterSkipped: 0,
  recipes: [],
  meals: [],
  favorites: [],
  ...over,
});

/** The review of `p` against `f`, in English; a star's food is named only when it is "egg". */
const review = (p: FoodImportPlan, f: FoodFile, style: NumberStyle = 'comma-point'): ImportReview =>
  reviewCopy(
    foodReviewPlan(p, f, (id) => (id === 'egg' ? 'Egg, whole' : null)),
    copyIn(style),
  );

/** Every line as "label: value", its details and names after it, block by block. */
const lines = (r: ImportReview): string[] =>
  r.blocks.flatMap((b) => [
    `# ${b.title}`,
    ...b.lines.flatMap((l) => [
      `${l.label}: ${l.value}`,
      ...l.details,
      ...l.names,
      ...(l.more ? [l.more] : []),
    ]),
  ]);

describe('foodReviewPlan', () => {
  it('names the new entries, their days and the span they land on, oldest first', () => {
    const entries = [entry('2026-03-03'), entry('2026-03-02'), entry('2026-03-03')];
    expect(lines(review(plan({ entries }), file({ entries })))).toEqual([
      '# Food',
      'Diary entries: 3',
      'Days: 2',
      'From [2026-03-02] to [2026-03-03]',
    ]);
  });

  it('names a single day as that day', () => {
    const entries = [entry('2026-03-02'), entry('2026-03-02')];
    expect(lines(review(plan({ entries }), file({ entries })))).toContain('On [2026-03-02]');
  });

  it("names the lifter's own foods and stars, and counts what is already here", () => {
    const r = review(
      plan({ skipped: 3, foods: [BAR], favorites: ['f', 'egg', 'off:1'] }),
      file({ foods: [BAR, { ...BAR, id: 'twin' }], favorites: ['f', 'egg', 'off:1', 'rice'] }),
    );
    expect(lines(r)).toEqual([
      '# Food',
      'Your foods: 1',
      'Bar',
      'Favorites: 3',
      'Bar',
      'Egg, whole',
      'and 1 more',
      '# Already here, left as it is',
      'Diary entries already logged: 3',
      'Foods you already have: 1',
      'Favorites already starred: 1',
    ]);
    expect(r.writes).toBe(true);
    expect(r.lead).toBe(en['plan.reviewLead']);
  });

  it('adds up the water it brings, and counts the drinks already logged', () => {
    const water = [
      { row: 2, date: '2026-03-02', ml: 500 },
      { row: 3, date: '2026-03-02', ml: 1250 },
    ];
    expect(lines(review(plan({ water, waterSkipped: 1 }), file({ water })))).toEqual([
      '# Food',
      'Water entries: 2',
      'Days: 1',
      'Total: 1,750 ml',
      '# Already here, left as it is',
      'Water already logged: 1',
    ]);
  });

  it('names the rows it cannot read, a run as one span, then what a row needs', () => {
    const r = review(plan(), file({ invalidRows: [17, 4, 9, 10, 11, 12] }));
    expect(r.refused).toEqual({
      rows: "Rows that can't be read: 4, 9–12, 17",
      hint: en['foodData.badRowsHint'],
    });
    expect(r.lead).toBe(en['plan.reviewNothingRead']);
    expect(r.writes).toBe(false);
  });

  it('counts the rows past six spans instead of listing them', () => {
    const r = review(plan(), file({ invalidRows: [2, 4, 6, 8, 10, 12, 14, 15] }));
    expect(r.refused?.rows).toBe("Rows that can't be read: 2, 4, 6, 8, 10, 12 and 2 more");
  });

  // A count is grouped and a row is not: row 1200 is the spreadsheet's own number.
  it("writes the counts in the lifter's style, the rows as the spreadsheet numbers them", () => {
    const r = review(plan({ skipped: 1200 }), file({ invalidRows: [4, 1200] }), 'point-comma');
    expect(lines(r)).toContain('Diary entries already logged: 1.200');
    expect(r.refused?.rows).toBe("Rows that can't be read: 4; 1200");
  });

  // v12 (owner's call, 2026-12-10): the days marked unknown or fasted are news by themselves.
  it('counts the day marks it brings with their span, and the ones the device keeps', () => {
    const mark = (date: string, status: 'unknown' | 'fasted') => ({
      row: 3,
      date,
      kind: 'food' as const,
      status,
    });
    const marks = [mark('2026-03-01', 'unknown'), mark('2026-03-04', 'fasted')];
    const r = review(plan({ marks }), file({ marks: [...marks, mark('2026-03-02', 'fasted')] }));
    expect(lines(r)).toEqual([
      '# Food',
      'Days marked unknown or fasted: 2',
      'From [2026-03-01] to [2026-03-04]',
      '# Already here, left as it is',
      'Days already marked, or fasts on a day with food: 1',
    ]);
    expect(r.writes).toBe(true);
  });

  // Everything in it is logged already: the review says so and offers nothing to write.
  it('says nothing is new when all of it is already here', () => {
    const r = review(plan({ skipped: 1 }), file({ entries: [entry('2026-03-02')] }));
    expect(r.writes).toBe(false);
    expect(r.lead).toBe(en['plan.reviewNothingNew']);
  });
});
