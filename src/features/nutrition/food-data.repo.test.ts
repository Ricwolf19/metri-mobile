import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  customFoods,
  dayMarks,
  foodBarcodes,
  foodLogs,
  programs,
  users,
  waterLogs,
  type FoodLog,
} from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const { diaryRows, importFoodFile, previewFoodImport, waterRows } =
  await import('./food-data.repo');
const { readFoodFile } = await import('./food-import');
const { diaryCsv } = await import('./food-csv');
const { buildExport } = await import('@/features/plan/export-data');
const { setDayMark } = await import('./day-marks.repo');

const A = 'u-a';
const B = 'u-b';
const TODAY = '2026-11-29';

const fileOf = (text: string) => {
  const result = readFoodFile(text, TODAY);
  if (!result.ok) throw new Error(`expected a file, got ${result.reason}`);
  return result.file;
};

const diaryOf = (userId: string) =>
  db.select().from(foodLogs).where(eq(foodLogs.userId, userId)).all();

/** What an entry says, without its ids and stamps. */
const eaten = (rows: FoodLog[]) =>
  rows
    .map(({ date, meal, name, grams, kcal, proteinG, carbsG, fatG, fiberG }) =>
      [date, meal, name, grams, kcal, proteinG, carbsG, fatG, fiberG].join('|'),
    )
    .sort();

const CSV = [
  'date,meal,food,grams,kcal,protein_g,carbs_g,fat_g',
  '2026-03-02,breakfast,Oats,60,227,8,40,4',
  '2026-03-02,breakfast,Oats,60,227,8,40,4',
  '2026-03-03,lunch,"Rice, white",150,195,4,42,0.4',
].join('\n');

const markedBy = (userId: string) =>
  db
    .select()
    .from(dayMarks)
    .where(eq(dayMarks.userId, userId))
    .all()
    .map((m) => `${m.date}|${m.kind}|${m.status}`)
    .sort();

const drunkBy = (userId: string) =>
  db
    .select({ date: waterLogs.date, ml: waterLogs.ml })
    .from(waterLogs)
    .where(eq(waterLogs.userId, userId))
    .all()
    .map((w) => `${w.date}|${w.ml}`)
    .sort();

beforeEach(() => {
  db.delete(dayMarks).run();
  db.delete(foodLogs).run();
  db.delete(waterLogs).run();
  db.delete(customFoods).run();
  db.delete(foodBarcodes).run();
  db.delete(programs).run();
  db.delete(users).run();
  db.insert(users)
    .values([
      { id: A, email: null, authKind: 'local' },
      { id: B, email: null, authKind: 'local' },
    ])
    .run();
});

describe('importFoodFile', () => {
  it('writes snapshots like a quick add: fresh ids, the importer as owner, stamped for sync', () => {
    const before = Date.now();

    expect(importFoodFile(A, fileOf(CSV))).toEqual({
      added: 3,
      skipped: 0,
      foods: 0,
      marks: 0,
      water: 0,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });

    const rows = diaryOf(A);
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((r) => r.id)).size).toBe(3);
    expect(rows.every((r) => r.foodId === null && r.userId === A)).toBe(true);
    expect(rows.every((r) => r.updatedAt.getTime() >= before)).toBe(true);
    // History sits on its own day, in the file's order.
    const byName = (name: string) => rows.filter((r) => r.name === name);
    expect(byName('Rice, white')[0].createdAt.getTime()).toBeGreaterThan(
      Math.max(...byName('Oats').map((r) => r.createdAt.getTime())),
    );
    expect(new Date(byName('Oats')[0].createdAt).getDate()).toBe(2);
  });

  it('adds nothing on a second import of the same file', () => {
    importFoodFile(A, fileOf(CSV));
    expect(importFoodFile(A, fileOf(CSV))).toEqual({
      added: 0,
      skipped: 3,
      foods: 0,
      marks: 0,
      water: 0,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });
    expect(diaryOf(A)).toHaveLength(3);
  });

  it("checks against the importer's own diary only", () => {
    importFoodFile(A, fileOf(CSV));
    expect(importFoodFile(B, fileOf(CSV))).toMatchObject({ added: 3, skipped: 0 });
  });

  it('previews the numbers it then writes, writing nothing itself', () => {
    importFoodFile(A, fileOf('date,meal,food,grams,kcal\n2026-03-02,breakfast,Oats,60,227'));
    const file = fileOf(CSV);

    const preview = previewFoodImport(A, file);

    expect([preview.entries.length, preview.skipped]).toEqual([2, 1]);
    expect(diaryOf(A)).toHaveLength(1);
    expect(importFoodFile(A, file)).toMatchObject({ added: 2, skipped: 1 });
  });
});

describe('the diary out and back in', () => {
  it('round-trips the CSV export into another lifter, and a repeat adds nothing', () => {
    importFoodFile(A, fileOf(CSV));
    const csv = diaryCsv(diaryRows(A));

    expect(importFoodFile(B, fileOf(csv))).toEqual({
      added: 3,
      skipped: 0,
      foods: 0,
      marks: 0,
      water: 0,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });
    expect(eaten(diaryOf(B))).toEqual(eaten(diaryOf(A)));
    expect(importFoodFile(B, fileOf(csv))).toMatchObject({ added: 0, skipped: 3 });
  });

  it('writes the CSV by day, then meal, Other last', () => {
    db.insert(foodLogs)
      .values([
        { id: '1', userId: A, date: '2026-03-03', meal: 'breakfast', name: 'Next day', kcal: 1 },
        { id: '4', userId: A, date: '2026-03-02', meal: 'other', name: 'Shake', kcal: 1 },
        { id: '2', userId: A, date: '2026-03-02', meal: 'snack', name: 'Snack', kcal: 1 },
        { id: '3', userId: A, date: '2026-03-02', meal: 'breakfast', name: 'Breakfast', kcal: 1 },
      ])
      .run();
    expect(diaryRows(A).map((r) => r.name)).toEqual(['Breakfast', 'Snack', 'Shake', 'Next day']);
  });

  it('round-trips the water through the CSV, and a repeat adds nothing', () => {
    const file = fileOf('date,meal,food,kcal,water_ml\n2026-03-02,,,,500\n2026-03-02,,,,500');
    expect(importFoodFile(A, file)).toEqual({
      added: 0,
      skipped: 0,
      foods: 0,
      marks: 0,
      water: 2,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });

    const csv = diaryCsv(diaryRows(A), waterRows(A));
    expect(importFoodFile(B, fileOf(csv))).toEqual({
      added: 0,
      skipped: 0,
      foods: 0,
      marks: 0,
      water: 2,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });
    expect(drunkBy(B)).toEqual(['2026-03-02|500', '2026-03-02|500']);
    expect(importFoodFile(B, fileOf(csv))).toEqual({
      added: 0,
      skipped: 2,
      foods: 0,
      marks: 0,
      water: 0,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });
  });

  it('round-trips the water through the JSON export, owned and stamped by the importer', () => {
    db.insert(waterLogs)
      .values({ id: 'w', userId: A, date: '2026-03-02', ml: 330, updatedAt: new Date(0) })
      .run();
    const json = JSON.stringify(buildExport(A, 'food'));

    expect(importFoodFile(B, fileOf(json))).toMatchObject({ water: 1 });
    const [drink] = db.select().from(waterLogs).where(eq(waterLogs.userId, B)).all();
    expect(drink).toMatchObject({ date: '2026-03-02', ml: 330 });
    expect(drink.id).not.toBe('w');
    expect(drink.updatedAt.getTime()).toBeGreaterThan(0);
  });

  it("round-trips the JSON export with the lifter's own foods, never doubling them", () => {
    db.insert(customFoods)
      .values({
        id: 'bar',
        userId: A,
        name: 'Protein bar',
        kcal: 350,
        proteinG: 30,
        carbsG: 40,
        fatG: 9,
        fiberG: 5,
        servingG: 60,
      })
      .run();
    db.insert(foodLogs)
      .values({
        id: 'l',
        userId: A,
        date: '2026-03-02',
        meal: 'snack',
        foodId: 'bar',
        name: 'Protein bar',
        grams: 60,
        kcal: 210,
        proteinG: 18,
        carbsG: 24,
        fatG: 5.4,
        fiberG: 3,
      })
      .run();
    const json = JSON.stringify(buildExport(A, 'food'));

    expect(importFoodFile(B, fileOf(json))).toEqual({
      added: 1,
      skipped: 0,
      foods: 1,
      marks: 0,
      water: 0,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });
    const [food] = db.select().from(customFoods).where(eq(customFoods.userId, B)).all();
    expect(food).toMatchObject({ name: 'Protein bar', servingG: 60 });
    expect(food.id).not.toBe('bar');
    expect(diaryOf(B)[0].foodId).toBe(food.id);

    expect(importFoodFile(B, fileOf(json))).toEqual({
      added: 0,
      skipped: 1,
      foods: 0,
      marks: 0,
      water: 0,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });
    expect(db.select().from(customFoods).where(eq(customFoods.userId, B)).all()).toHaveLength(1);
  });

  // `/food/new` trims a name but keeps its inner spaces; the file reads them collapsed.
  it("adds nothing back to the lifter's own diary, a food typed with two spaces included", () => {
    db.insert(customFoods)
      .values({ id: 'bar', userId: A, name: 'Protein  bar', kcal: 350, servingG: 60 })
      .run();
    db.insert(foodLogs)
      .values({
        id: 'l',
        userId: A,
        date: '2026-03-02',
        meal: 'snack',
        foodId: 'bar',
        name: 'Protein  bar',
        grams: 60,
        kcal: 210,
      })
      .run();

    const json = JSON.stringify(buildExport(A, 'food'));
    expect(importFoodFile(A, fileOf(json))).toEqual({
      added: 0,
      skipped: 1,
      foods: 0,
      marks: 0,
      water: 0,
      recipes: 0,
      meals: 0,
      favorites: 0,
    });
    expect(db.select().from(customFoods).where(eq(customFoods.userId, A)).all()).toHaveLength(1);
  });

  it('carries the package codes on the lifter’s own foods, the importer’s own link winning', () => {
    db.insert(customFoods)
      .values([
        { id: 'bar', userId: A, name: 'Protein bar', kcal: 350, servingG: 60 },
        { id: 'milk', userId: A, name: 'Leche', kcal: 62, servingG: 250 },
      ])
      .run();
    db.insert(foodBarcodes)
      .values([
        { id: 'c1', userId: A, code: '7501030467090', customFoodId: 'bar' },
        { id: 'c2', userId: A, code: '75007614', customFoodId: 'milk' },
        // A code on a food the file does not carry: it points at nothing, and stays out.
        { id: 'c3', userId: A, code: '7501055300846', customFoodId: 'gone' },
      ])
      .run();
    // B already finds a food of theirs by the milk's code.
    db.insert(customFoods).values({ id: 'b-milk', userId: B, name: 'Mi leche', kcal: 60 }).run();
    db.insert(foodBarcodes)
      .values({ id: 'b1', userId: B, code: '75007614', customFoodId: 'b-milk' })
      .run();

    const json = JSON.stringify(buildExport(A, 'food'));
    expect(JSON.parse(json).data.foodBarcodes).toHaveLength(3);
    expect(importFoodFile(B, fileOf(json))).toMatchObject({ foods: 2 });

    const mine = new Map(
      db
        .select()
        .from(customFoods)
        .where(eq(customFoods.userId, B))
        .all()
        .map((f) => [f.id, f.name]),
    );
    const codes = db
      .select()
      .from(foodBarcodes)
      .where(eq(foodBarcodes.userId, B))
      .all()
      .map((c) => [c.code, mine.get(c.customFoodId)])
      .sort();
    expect(codes).toEqual([
      ['75007614', 'Mi leche'],
      ['7501030467090', 'Protein bar'],
    ]);
  });

  it('keeps a diary entry’s link to a scanned product the extract still lists', () => {
    db.insert(foodLogs)
      .values([
        {
          id: 'l1',
          userId: A,
          date: '2026-03-02',
          meal: 'breakfast',
          foodId: 'off:7501030467090',
          name: 'Pan Bimbo cero cero',
          grams: 55.5,
          kcal: 113,
        },
        {
          id: 'l2',
          userId: A,
          date: '2026-03-02',
          meal: 'breakfast',
          foodId: 'off:7501055300853',
          name: 'Gone',
          grams: 10,
          kcal: 10,
        },
      ])
      .run();
    importFoodFile(B, fileOf(JSON.stringify(buildExport(A, 'food'))));
    expect(
      diaryOf(B)
        .map((e) => [e.name, e.foodId])
        .sort(),
    ).toEqual([
      ['Gone', null],
      ['Pan Bimbo cero cero', 'off:7501030467090'],
    ]);
  });

  it('reads only the food of a full backup', () => {
    db.insert(programs).values({ id: 'p', name: 'Mine', isCustom: true, userId: A }).run();
    db.insert(foodLogs)
      .values({ id: 'l', userId: A, date: '2026-03-02', meal: 'lunch', name: 'Rice', kcal: 195 })
      .run();

    expect(importFoodFile(B, fileOf(JSON.stringify(buildExport(A))))).toMatchObject({ added: 1 });
    expect(db.select().from(programs).where(eq(programs.userId, B)).all()).toEqual([]);
  });
});

// Owner's call, 2026-12-10: the day marks travel with the food data (export v12).
describe('day marks out and back in', () => {
  it("carries the marks to another lifter, the device's own mark winning", () => {
    setDayMark(A, '2026-03-01', 'food', 'unknown');
    setDayMark(A, '2026-03-04', 'food', 'fasted');
    setDayMark(A, '2026-03-04', 'water', 'unknown');
    setDayMark(B, '2026-03-01', 'food', 'fasted');
    const json = JSON.stringify(buildExport(A, 'food'));

    expect(importFoodFile(B, fileOf(json))).toMatchObject({ marks: 2 });
    expect(markedBy(B)).toEqual([
      '2026-03-01|food|fasted',
      '2026-03-04|food|fasted',
      '2026-03-04|water|unknown',
    ]);
    // A repeat adds nothing.
    expect(importFoodFile(B, fileOf(json))).toMatchObject({ marks: 0 });
  });

  it('never lands a fast on a day with food, and clears one the file fills', () => {
    db.insert(foodLogs)
      .values({ id: 'b1', userId: B, date: '2026-03-04', meal: 'lunch', name: 'Rice', kcal: 195 })
      .run();
    setDayMark(A, '2026-03-04', 'food', 'fasted');
    setDayMark(B, '2026-03-02', 'food', 'fasted');
    const fast = JSON.stringify(buildExport(A, 'food'));
    expect(importFoodFile(B, fileOf(fast))).toMatchObject({ marks: 0 });

    // Oats on 2 March land on B's fast, which goes.
    importFoodFile(B, fileOf(CSV));
    expect(markedBy(B)).toEqual([]);
  });
});
