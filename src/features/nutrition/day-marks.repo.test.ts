import { beforeEach, describe, expect, it, vi } from 'vitest';

import { dayMarks, foodLogs, syncDeletions, users, waterLogs } from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const repo = await import('./day-marks.repo');
const { addEntry, addMealsEntries, logFood } = await import('./food-log.repo');
const { copyEntries } = await import('./food-copy.repo');
const { addWater } = await import('./water.repo');

const U = 'u-1';
const DAY = '2026-12-08';

const item = {
  foodId: null,
  name: 'Tacos',
  grams: null,
  kcal: 600,
  proteinG: 30,
  carbsG: 60,
  fatG: 20,
  fiberG: 5,
};
const food = { meal: 'lunch' as const, ...item };
const rice = { kcal: 130, proteinG: 2.7, carbsG: 28, fatG: 0.3, fiberG: 0.4 };

const marks = (date = DAY) => repo.dayMarksQuery(U, date).all();

beforeEach(() => {
  for (const t of [dayMarks, foodLogs, waterLogs, syncDeletions, users]) db.delete(t).run();
  db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
});

describe('day marks', () => {
  it('keeps one mark per day and kind, the newest winning', () => {
    expect(repo.setDayMark(U, DAY, 'food', 'unknown')).toBe(true);
    expect(repo.setDayMark(U, DAY, 'food', 'fasted')).toBe(true);
    expect(repo.setDayMark(U, DAY, 'water', 'unknown')).toBe(true);
    expect(
      marks()
        .map((m) => [m.kind, m.status])
        .sort(),
    ).toEqual([
      ['food', 'fasted'],
      ['water', 'unknown'],
    ]);
  });

  it('refuses a fast on water, and a fast on a day that holds food', () => {
    expect(repo.setDayMark(U, DAY, 'water', 'fasted')).toBe(false);
    addEntry(U, { ...food, date: DAY });
    expect(repo.setDayMark(U, DAY, 'food', 'fasted')).toBe(false);
    expect(marks()).toEqual([]);
  });

  it('clears a mark, and writes no tombstone: the table is local only', () => {
    repo.setDayMark(U, DAY, 'food', 'unknown');
    repo.clearDayMark(U, DAY, 'food');
    expect(marks()).toEqual([]);
    expect(db.select().from(syncDeletions).all()).toEqual([]);
  });

  // Owner's call, 2026-12-10: logging a food on a fasted day clears the fast.
  it('loses a fast to the first food logged that day, by any writer', () => {
    for (const d of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) {
      repo.setDayMark(U, d, 'food', 'fasted');
    }
    addEntry(U, { ...food, date: '2026-12-01' });
    copyEntries(U, [food], ['2026-12-02']);
    addMealsEntries(U, [{ date: '2026-12-03', meal: 'dinner', items: [item] }]);
    logFood(
      U,
      { date: '2026-12-04', meal: 'lunch' },
      { id: 'rice', name: 'Rice', ...rice },
      150,
      1,
    );
    expect(repo.marksBetweenQuery(U, '2026-12-01', '2026-12-04').all()).toEqual([]);
  });

  // Every add goes through one writer (`writeEntry`), the food it joins included: a fast still
  // found beside food (a file, an older write) goes once more is logged into that food.
  it('loses a fast to a food that grows an entry the day already holds', () => {
    logFood(U, { date: DAY, meal: 'lunch' }, { id: 'rice', name: 'Rice', ...rice }, 150, 1);
    db.insert(dayMarks)
      .values({ id: 'm', userId: U, date: DAY, kind: 'food', status: 'fasted' })
      .run();
    const grown = logFood(
      U,
      { date: DAY, meal: 'lunch' },
      { id: 'rice', name: 'Rice', ...rice },
      50,
      1,
    );
    expect(grown.joined).toBe(true);
    expect(marks()).toEqual([]);
  });

  it('keeps an unknown mark whatever is logged after it', () => {
    repo.setDayMark(U, DAY, 'food', 'unknown');
    repo.setDayMark(U, DAY, 'water', 'unknown');
    addEntry(U, { ...food, date: DAY });
    addWater(U, DAY, 250);
    expect(marks()).toHaveLength(2);
  });

  it("reads the diary's activity over a span, the lifter's own only", () => {
    db.insert(users).values({ id: 'u-2', email: null, authKind: 'local' }).run();
    addEntry(U, { ...food, date: '2026-12-05' });
    addEntry(U, { ...food, date: '2026-12-05' });
    addEntry('u-2', { ...food, date: '2026-12-06' });
    addWater(U, '2026-12-06', 500);
    repo.setDayMark(U, '2026-12-07', 'food', 'fasted');
    repo.setDayMark('u-2', '2026-12-07', 'water', 'unknown');
    const a = repo.diaryActivity(U, '2026-12-01', '2026-12-10');
    expect([...new Set(a.foodDays)]).toEqual(['2026-12-05']);
    expect(a.waterDays).toEqual(['2026-12-06']);
    expect([...a.marks]).toEqual([['2026-12-07', { food: 'fasted' }]]);
    expect(a.phaseStart).toBeNull();
  });
});
