import { describe, expect, it } from 'vitest';

import type { TFunction } from '@/i18n';
import { en } from '@/i18n/en';
import { interpolate } from '@/i18n/interpolate';
import type { NumberStyle } from '@/lib/number-format';

import {
  planJsonImport,
  reviewCopy,
  type HeldKeys,
  type ImportData,
  type ReviewPlan,
} from './import-review';
import { IMPORT_TABLES, TRAINING_TABLES, type ImportTable } from './validate-import';

/** The English copy in `style`, with dates bracketed so a test sees which day was named. */
const copyIn = (style: NumberStyle) => {
  const t: TFunction = (key, vars) => interpolate(en[key], vars, style);
  return { t, dateKey: (key: string) => `[${key}]`, style };
};
const copy = copyIn('comma-point');

const NOTHING: HeldKeys = { keys: {}, runningProgram: false, activePhase: false };
const noName = () => null;

/** A local noon: the session's day stays the same day in any time zone the test runs in. */
const at = (day: string) => new Date(`${day}T12:00:00`).toISOString();

const session = (id: string, day: string, workoutDayId: string, status = 'completed') => ({
  id,
  userProgramId: 'up',
  workoutDayId,
  weekNumber: 1,
  status,
  startedAt: at(day),
});

const TRAINING: ImportData = {
  programs: [
    { id: 'p', name: 'Upper Lower' },
    { id: 'copy', name: 'Upper Lower', userProgramId: 'up' },
  ],
  routines: [{ id: 'r', programId: 'copy', name: 'Block 1' }],
  workoutDays: [
    { id: 'd1', routineId: 'r', name: 'Upper' },
    { id: 'd2', routineId: 'r', name: 'Lower' },
  ],
  userPrograms: [{ id: 'up', programId: 'p', status: 'active' }],
  workoutLogs: [
    session('l1', '2026-03-02', 'd1'),
    session('l2', '2026-03-04', 'd2'),
    session('l3', '2026-03-06', 'd1'),
    session('l4', '2026-03-09', 'd2'),
    // A planned split resolved without training it is no session.
    session('l5', '2026-03-11', 'd1', 'skipped'),
  ],
  setLogs: [
    { id: 's1', workoutLogId: 'l1', exerciseId: 'x', setNumber: 1, weightKg: 60, reps: 8 },
    { id: 's2', workoutLogId: 'l1', exerciseId: 'x', setNumber: 2, weightKg: 60, reps: 8 },
  ],
  trainingDays: [
    { id: 't1', date: '2026-03-02', status: 'trained' },
    { id: 't2', date: '2026-03-04', status: 'trained' },
    // The file's own repeat of a day: the device's index takes the first one only.
    { id: 't3', date: '2026-03-04', status: 'rest' },
  ],
};

const lineOf = (plan: ReviewPlan, label: string) =>
  reviewCopy(plan, copy)
    .blocks.flatMap((b) => b.lines)
    .find((l) => l.label === label);

describe('planJsonImport', () => {
  it('names the programs, the one followed, and the latest sessions by day and split', () => {
    const plan = planJsonImport(TRAINING, TRAINING_TABLES, NOTHING, noName);
    const review = reviewCopy(plan, copy);

    expect(review.lead).toBe(en['plan.reviewLead']);
    expect(review.writes).toBe(true);
    expect(review.blocks.map((b) => b.title)).toEqual(['Training', 'Already here, left as it is']);
    expect(lineOf(plan, 'Your programs')).toMatchObject({ value: '1', names: ['Upper Lower'] });
    expect(lineOf(plan, 'Programs followed')).toMatchObject({ value: '1', names: ['Upper Lower'] });
    expect(lineOf(plan, 'Sessions')).toEqual({
      label: 'Sessions',
      value: '4',
      details: ['From [2026-03-02] to [2026-03-09]', 'Most recent:'],
      names: [
        'Monday, [2026-03-09] · Lower',
        'Friday, [2026-03-06] · Upper',
        'Wednesday, [2026-03-04] · Lower',
      ],
      more: null,
    });
    expect(lineOf(plan, 'Sets')?.value).toBe('2');
    expect(lineOf(plan, 'Days marked on the calendar')?.value).toBe('2');
    expect(lineOf(plan, 'Days already marked on your calendar')?.value).toBe('1');
  });

  it('keeps out what the device already holds, as the import does', () => {
    const held: HeldKeys = {
      keys: {
        trainingDays: ['2026-03-02'],
        exerciseNotes: ['barbell-back-squat'],
        exerciseSettings: [],
      },
      runningProgram: true,
      activePhase: false,
    };
    const data: ImportData = {
      ...TRAINING,
      exercises: [{ id: 'mine', name: 'My Move', category: 'core' }],
      exerciseNotes: [
        // On a catalogue exercise the device already annotated: the device's note wins.
        { id: 'n1', exerciseId: 'barbell-back-squat', note: 'Knees out' },
        // On the file's own exercise: a fresh copy, so nothing on the device can meet it.
        { id: 'n2', exerciseId: 'mine', note: 'Slow' },
      ],
    };
    const plan = planJsonImport(data, TRAINING_TABLES, held, noName);

    expect(plan.skipped).toEqual([
      { kind: 'calendar', n: 2 },
      { kind: 'notes', n: 1 },
    ]);
    expect(plan.notes).toEqual([{ kind: 'abandoned', n: 1 }]);
    expect(lineOf(plan, 'Exercise notes')?.value).toBe('1');
    expect(lineOf(plan, 'Programs saved as abandoned: only one runs at a time')?.value).toBe('1');
  });

  // Scoped means scoped: the Train tab's review counts only its own tables, whatever else the
  // file holds.
  it("reads only the module's own tables from a full backup", () => {
    const data: ImportData = {
      ...TRAINING,
      bodyMetrics: [{ id: 'b', date: '2026-03-02', weightKg: 80 }],
      foodLogs: [{ id: 'f', date: '2026-03-02', meal: 'lunch', name: 'Rice', kcal: 200 }],
      reminders: [{ id: 'rem', title: 'Weigh in' }],
    };

    const training = planJsonImport(data, TRAINING_TABLES, NOTHING, noName);
    expect(training.sections.map((s) => s.module)).toEqual(['training']);

    const all = planJsonImport(data, IMPORT_TABLES, NOTHING, noName);
    expect(all.sections.map((s) => s.module)).toEqual(['training', 'body', 'food', 'other']);
  });

  it('caps a long list of names with how many more there are', () => {
    const exercises = Array.from({ length: 9 }, (_, i) => ({
      id: `e${i}`,
      name: `Move ${i + 1}`,
      category: 'core',
    }));
    const plan = planJsonImport({ exercises }, TRAINING_TABLES, NOTHING, noName);

    expect(lineOf(plan, 'Your exercises')).toMatchObject({
      value: '9',
      names: ['Move 1', 'Move 2', 'Move 3', 'Move 4', 'Move 5'],
      more: 'and 4 more',
    });
  });

  it('words the food share: foods, recipes, stars, the diary and the water', () => {
    const data: ImportData = {
      customFoods: [
        { id: 'bar', name: 'Protein bar', kcal: 380 },
        { id: 'stew-food', name: 'Beef stew', kcal: 120 },
      ],
      recipes: [{ id: 'stew', name: 'Beef stew', foodId: 'stew-food' }],
      foodFavorites: [
        { id: 'f1', foodId: 'bar' },
        { id: 'f2', foodId: 'egg' },
        { id: 'f3', foodId: 'gone' },
      ],
      foodBarcodes: [
        { id: 'c1', code: '7501000000001', customFoodId: 'bar' },
        // Its food is not in the file: the import leaves it out.
        { id: 'c2', code: '7501000000002', customFoodId: 'elsewhere' },
      ],
      foodLogs: [
        { id: 'l1', date: '2026-03-02', meal: 'lunch', name: 'Rice', kcal: 200 },
        { id: 'l2', date: '2026-03-02', meal: 'dinner', name: 'Rice', kcal: 200 },
        { id: 'l3', date: '2026-03-05', meal: 'lunch', name: 'Rice', kcal: 200 },
      ],
      waterLogs: [
        { id: 'w1', date: '2026-03-02', ml: 500 },
        { id: 'w2', date: '2026-03-02', ml: 750 },
        { id: 'w3', date: '2026-03-03', ml: 1000 },
      ],
    };
    const name = (id: string) => (id === 'egg' ? 'Egg, whole' : null);
    const plan = planJsonImport(data, IMPORT_TABLES, NOTHING, name);

    // A recipe's own food reads as the recipe, never as a food of its own.
    expect(lineOf(plan, 'Your foods')).toMatchObject({ value: '1', names: ['Protein bar'] });
    expect(lineOf(plan, 'Recipes')).toMatchObject({ value: '1', names: ['Beef stew'] });
    // A star nobody can name is counted, not dropped.
    expect(lineOf(plan, 'Favorites')).toMatchObject({
      value: '3',
      names: ['Protein bar', 'Egg, whole'],
      more: 'and 1 more',
    });
    expect(lineOf(plan, 'Barcodes on your foods')?.value).toBe('1');
    expect(lineOf(plan, 'Barcodes already in use, or without their food')?.value).toBe('1');
    expect(lineOf(plan, 'Diary entries')).toMatchObject({
      value: '3',
      details: ['Days: 2', 'From [2026-03-02] to [2026-03-05]'],
    });
    expect(lineOf(plan, 'Water entries')).toMatchObject({
      value: '3',
      details: ['Days: 2', 'Total: 2,250 ml'],
    });
  });

  // A table added after this review (a new local table joining a module) is counted in its
  // module rather than left out of what the lifter is shown.
  it('counts a table it has no words for in a generic line', () => {
    // No such table yet: one in no module's list, as a newer build's table would be here.
    const later = 'bodyScans' as ImportTable;
    const data = { [later]: [{ id: 'i1' }, { id: 'i2' }] } as ImportData;
    const plan = planJsonImport(data, [...IMPORT_TABLES, later], NOTHING, noName);

    expect(plan.sections).toEqual([{ module: 'other', facts: [{ kind: 'other', n: 2 }] }]);
    expect(lineOf(plan, 'Other records')?.value).toBe('2');
    expect(plan.writes).toBe(true);
  });

  it('says so when everything in the file is already here', () => {
    const data: ImportData = { trainingDays: [{ id: 't', date: '2026-03-02', status: 'rest' }] };
    const held: HeldKeys = { ...NOTHING, keys: { trainingDays: ['2026-03-02'] } };
    const review = reviewCopy(planJsonImport(data, TRAINING_TABLES, held, noName), copy);

    expect(review.writes).toBe(false);
    expect(review.lead).toBe(en['plan.reviewNothingNew']);
  });
});

describe('reviewCopy', () => {
  const empty: ReviewPlan = { sections: [], skipped: [], notes: [], refused: [], writes: false };

  it('names the unreadable rows as spans, split as the number style lists them', () => {
    const plan = { ...empty, refused: [17, 4, 9, 10, 11, 12] };

    expect(reviewCopy(plan, copy).refused).toEqual({
      rows: "Rows that can't be read: 4, 9–12, 17",
      hint: en['foodData.badRowsHint'],
    });
    // A decimal comma reads "4, 9" as a number: the spans are split by semicolons there.
    expect(reviewCopy(plan, copyIn('point-comma')).refused?.rows).toBe(
      "Rows that can't be read: 4; 9–12; 17",
    );
    expect(reviewCopy(plan, copy).lead).toBe(en['plan.reviewNothingRead']);
  });

  it('writes one day as that day, and every count in the number style', () => {
    const plan: ReviewPlan = {
      ...empty,
      sections: [
        {
          module: 'food',
          facts: [
            { kind: 'diary', n: 1200, days: 1, span: { from: '2026-03-02', to: '2026-03-02' } },
          ],
        },
      ],
      writes: true,
    };

    expect(reviewCopy(plan, copyIn('point-comma')).blocks[0].lines[0]).toMatchObject({
      value: '1.200',
      details: ['Days: 1', 'On [2026-03-02]'],
    });
  });
});
