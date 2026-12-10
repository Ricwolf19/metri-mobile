import { describe, expect, it } from 'vitest';

import {
  dateSpan,
  entryKey,
  planFoodImport,
  readFoodFile,
  rowSpans,
  waterKey,
  type FileFood,
  type FoodEntry,
  type FoodFile,
} from './food-import';
import { FOOD_EXAMPLE } from './food-prompt';
import { FOODS } from './foods.data';

const TODAY = '2026-11-29';

const read = (text: string): FoodFile => {
  const result = readFoodFile(text, TODAY);
  if (!result.ok) throw new Error(`expected a file, got ${result.reason}`);
  return result.file;
};

describe('readFoodFile — CSV', () => {
  it('reads the English header with every column', () => {
    const file = read(
      'date,meal,food,grams,kcal,protein_g,carbs_g,fat_g,fiber_g\n' +
        '2026-03-02,lunch,Rice,150,195,4.1,42.3,0.4,0.6',
    );
    expect(file).toEqual({
      entries: [
        {
          row: 2,
          date: '2026-03-02',
          meal: 'lunch',
          name: 'Rice',
          grams: 150,
          kcal: 195,
          proteinG: 4.1,
          carbsG: 42.3,
          fatG: 0.4,
          fiberG: 0.6,
          foodId: null,
        },
      ],
      invalidRows: [],
      foods: [],
      water: [],
      recipes: [],
      meals: [],
      favorites: [],
    });
  });

  it('reads a Spanish spreadsheet: its headers, semicolons, decimal commas and meal words', () => {
    const file = read(
      '\uFEFFFecha;Comida;Alimento;Gramos;Kcal;Proteína (g);Carbohidratos (g);Grasa (g);Fibra (g)\r\n' +
        '2026-03-02;Desayuno;Avena;60;227;8,4;40;4;6\r\n' +
        '2026-03-02;Colación;"Barra; proteína";;210,5;20;22;7;\r\n' +
        '2026-03-02;Otros;Licuado;300;180;24;10;4;\r\n',
    );
    expect(file.invalidRows).toEqual([]);
    expect(
      file.entries.map((e) => [e.meal, e.name, e.grams, e.kcal, e.proteinG, e.fiberG]),
    ).toEqual([
      ['breakfast', 'Avena', 60, 227, 8.4, 6],
      ['snack', 'Barra; proteína', null, 211, 20, 0],
      ['other', 'Licuado', 300, 180, 24, 0],
    ]);
  });

  it('needs only the date, meal, food and kcal, leaving the macros at zero like a quick add', () => {
    const [entry] = read('meal,food,kcal,date\nsnack, Black  coffee ,5,2026-03-02').entries;
    expect(entry).toMatchObject({
      meal: 'snack',
      name: 'Black coffee',
      kcal: 5,
      grams: null,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
    });
  });

  it('names every row it cannot read by its spreadsheet number, and keeps the rest', () => {
    const file = read(
      [
        'date,meal,food,grams,kcal,protein_g',
        '2026-03-02,lunch,Rice,150,195,4', // 2
        '2026-02-30,lunch,Rice,150,195,4', // 3: no such day
        '2026-12-31,lunch,Rice,150,195,4', // 4: past the last day a copy may land on
        '02/03/2026,lunch,Rice,150,195,4', // 5: not YYYY-MM-DD
        '2026-03-02,brunch,Rice,150,195,4', // 6: no such meal
        '2026-03-02,lunch,,150,195,4', // 7: no name
        '2026-03-02,lunch,Rice,150,,4', // 8: no kcal
        '2026-03-02,lunch,Rice,150,-5,4', // 9: below zero
        '2026-03-02,lunch,Rice,150,195,abc', // 10: not a number
        '2026-03-02,lunch,Rice,150,99999,4', // 11: past the cap
        '2026-03-02,lunch,Rice,1e3,195,4', // 12: an exponent
        `2026-03-02,lunch,${'x'.repeat(121)},150,195,4`, // 13: name too long
        '', // 14: blank, skipped but counted
        '2026-03-03,dinner,Soup,0,120,6', // 15: zero grams = none given
        '0026-03-02,lunch,Rice,150,195,4', // 16: a year's typo, not history
      ].join('\n'),
    );
    expect(file.entries.map((e) => e.row)).toEqual([2, 15]);
    expect(file.entries[1].grams).toBeNull();
    expect(file.invalidRows).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16]);
  });

  // A copy lands up to a month ahead (`copyBounds`): those planned days export, and must come
  // back from their own file rather than read as unreadable rows.
  it('reads the days ahead a copy may land on, and none past them', () => {
    const file = read(
      [
        'date,meal,food,kcal,water_ml',
        `${TODAY},lunch,Rice,195,`, // 2: today
        '2026-12-30,lunch,Rice,195,', // 3: today + 31, the last a copy reaches
        '2026-12-31,lunch,Rice,195,', // 4: one past it
        '2026-12-30,,,,250', // 5: a drink ahead reads the same
        '2026-12-31,,,,250', // 6: and one past it does not
      ].join('\n'),
    );
    expect(file.entries.map((e) => e.date)).toEqual([TODAY, '2026-12-30']);
    expect(file.water.map((w) => w.date)).toEqual(['2026-12-30']);
    expect(file.invalidRows).toEqual([4, 6]);
  });

  it('reads both decimal marks when a number carries grouping', () => {
    const file = read(
      'date;meal;food;kcal\n2026-03-02;lunch;A;1.250,4\n2026-03-02;lunch;B;1,250.4',
    );
    expect(file.entries.map((e) => e.kcal)).toEqual([1250, 1250]);
  });

  it('asks for the columns it needs', () => {
    expect(readFoodFile('date,meal,kcal\n2026-03-02,lunch,100', TODAY)).toEqual({
      ok: false,
      reason: 'columns',
    });
  });

  it('reads an empty file, or a header alone, as nothing', () => {
    const nothing = {
      entries: [],
      invalidRows: [],
      foods: [],
      water: [],
      recipes: [],
      meals: [],
      favorites: [],
    };
    expect(read('')).toEqual(nothing);
    expect(read('date,meal,food,kcal\r\n')).toEqual(nothing);
  });

  it("reads the food AI prompt's own example without a bad row", () => {
    const file = read(FOOD_EXAMPLE);
    expect(file.invalidRows).toEqual([]);
    expect(file.entries.map((e) => e.name)).toEqual([
      'Rolled oats',
      'Whole milk',
      'Chicken breast, grilled',
      'Protein bar',
      'Whey shake',
    ]);
    expect(file.entries.map((e) => e.meal)).toContain('other');
    expect(file.water).toEqual([{ row: 7, date: '2026-03-02', ml: 500 }]);
  });
});

describe('readFoodFile — water', () => {
  it('reads a drink as the date and water_ml alone, beside the food of the same file', () => {
    const file = read(
      'date,meal,food,grams,kcal,water_ml\n' +
        '2026-03-02,lunch,Rice,150,195,\n' +
        '2026-03-02,,,,,500\n' +
        '2026-03-02,other,Water,,0,330\n' +
        '2026-03-02,,agua,,,412.6',
    );
    expect(file.invalidRows).toEqual([]);
    expect(file.entries.map((e) => e.name)).toEqual(['Rice']);
    expect(file.water).toEqual([
      { row: 3, date: '2026-03-02', ml: 500 },
      { row: 4, date: '2026-03-02', ml: 330 },
      { row: 5, date: '2026-03-02', ml: 413 },
    ]);
  });

  it('reads a file of water alone, in Spanish too', () => {
    const file = read('Fecha;Agua (ml)\r\n2026-03-02;1000\r\n2026-03-03;250,0');
    expect(file.water.map((w) => [w.date, w.ml])).toEqual([
      ['2026-03-02', 1000],
      ['2026-03-03', 250],
    ]);
  });

  // One or the other, never a guess: a food's calories beside water cannot be read as either.
  it('names a row that is both a food and a drink, and a drink that does not hold', () => {
    const file = read(
      'date,meal,food,kcal,water_ml\n' +
        '2026-03-02,breakfast,Coffee,5,250\n' +
        '2026-03-02,,,,0\n' +
        '2026-03-02,,,,9000\n' +
        '2030-01-01,,,,250\n' +
        '2026-03-02,,,,lots',
    );
    expect(file.water).toEqual([]);
    expect(file.entries).toEqual([]);
    expect(file.invalidRows).toEqual([2, 3, 4, 5, 6]);
  });

  // A zero is no water: a file that fills every food row's water_ml with 0 lost all its food.
  it('reads a food row whose water_ml is zero as food', () => {
    const csv = read(
      'date,meal,food,kcal,water_ml\n2026-03-02,breakfast,Coffee,5,0\n2026-03-02,lunch,Rice,195,0',
    );
    expect(csv.invalidRows).toEqual([]);
    expect(csv.water).toEqual([]);
    expect(csv.entries.map((e) => e.name)).toEqual(['Coffee', 'Rice']);
    const list = read(
      JSON.stringify([{ date: '2026-03-02', meal: 'snack', food: 'Apple', kcal: 80, water_ml: 0 }]),
    );
    expect(list.entries.map((e) => e.name)).toEqual(['Apple']);
  });

  it('reads water from a plain JSON list and from a metri export, after its diary', () => {
    expect(read(JSON.stringify([{ date: '2026-03-02', water_ml: 250 }])).water).toEqual([
      { row: 1, date: '2026-03-02', ml: 250 },
    ]);
    const doc = {
      app: 'metri',
      exportVersion: 9,
      data: {
        foodLogs: [{ date: '2026-03-02', meal: 'other', name: 'Shake', kcal: 120 }],
        waterLogs: [
          { id: 'w1', date: '2026-03-02', ml: 500 },
          { id: 'w2', date: 'yesterday', ml: 500 },
        ],
      },
    };
    const file = read(JSON.stringify(doc));
    expect(file.entries.map((e) => e.meal)).toEqual(['other']);
    expect(file.water).toEqual([{ row: 2, date: '2026-03-02', ml: 500 }]);
    expect(file.invalidRows).toEqual([3]);
  });
});

describe('readFoodFile — JSON', () => {
  it('reads a plain list with the CSV keys, numbers as numbers or as text', () => {
    const file = read(
      JSON.stringify([
        {
          date: '2026-03-02',
          meal: 'dinner',
          food: 'Salmon',
          grams: 180,
          kcal: 367,
          protein_g: 39.6,
        },
        {
          fecha: '2026-03-02',
          comida: 'cena',
          alimento: 'Arroz',
          gramos: '150',
          kcal: '195',
          proteinG: '4,1',
        },
        { date: '2026-03-02', meal: 'dinner' },
        'not an entry',
      ]),
    );
    expect(file.entries.map((e) => [e.name, e.meal, e.grams, e.proteinG])).toEqual([
      ['Salmon', 'dinner', 180, 39.6],
      ['Arroz', 'dinner', 150, 4.1],
    ]);
    expect(file.invalidRows).toEqual([3, 4]);
  });

  it("reads only a metri export's food: its own foods and each entry's link", () => {
    const catalog = FOODS[0].id;
    const doc = {
      app: 'metri',
      exportVersion: 8,
      data: {
        customFoods: [
          {
            id: 'f1',
            name: 'Protein bar',
            kcal: 350,
            proteinG: 30,
            carbsG: 40,
            fatG: 9,
            fiberG: 5,
            servingG: 60,
          },
          { id: 'f-bad', name: '', kcal: 10 },
        ],
        foodLogs: [
          {
            date: '2026-03-02',
            meal: 'snack',
            foodId: 'f1',
            name: 'Protein bar',
            grams: 60,
            kcal: 210,
            proteinG: 18,
          },
          {
            date: '2026-03-02',
            meal: 'lunch',
            foodId: catalog,
            name: 'Chicken',
            grams: 150,
            kcal: 248,
          },
          {
            date: '2026-03-02',
            meal: 'lunch',
            foodId: 'deleted-food',
            name: 'Old food',
            kcal: 100,
          },
          { date: '2026-03-02', meal: 'lunch', foodId: 'f-bad', name: 'Bad food', kcal: 10 },
          { date: '2026-03-02', meal: 'brunch', name: 'Unknown meal', kcal: 10 },
        ],
        programs: [{ id: 'p', name: 'Not food' }],
      },
    };
    const file = read(JSON.stringify(doc));
    expect(file.foods.map((f) => f.id)).toEqual(['f1']);
    expect(file.entries.map((e) => e.foodId)).toEqual(['f1', catalog, null, null]);
    expect(file.invalidRows).toEqual([5]);
  });

  // "2 slices" goes out as 214 g counted in 107 g slices, and comes back as two slices.
  it("keeps the unit an export's amount was counted in, while it is a real weight", () => {
    const line = { name: 'Pizza', grams: 214, kcal: 570 };
    const doc = {
      app: 'metri',
      exportVersion: 11,
      data: {
        foodLogs: [
          { date: '2026-03-02', meal: 'lunch', ...line, unitG: 107 },
          { date: '2026-03-02', meal: 'lunch', ...line, unitG: 'slice' },
          { date: '2026-03-02', meal: 'lunch', name: 'Tacos', kcal: 500, unitG: 107 },
        ],
        savedMeals: [{ id: 'm', name: 'Friday' }],
        savedMealItems: [{ savedMealId: 'm', ...line, unitG: 107 }],
        recipes: [{ id: 'r', name: 'Pot', servings: 2 }],
        recipeItems: [{ recipeId: 'r', ...line, unitG: 0 }],
      },
    };
    const file = read(JSON.stringify(doc));
    expect(file.entries.map((e) => e.unitG)).toEqual([107, null, null]);
    expect(file.meals[0].items[0].unitG).toBe(107);
    expect(file.recipes[0].items[0].unitG).toBeNull();
  });

  it.each([2, 4, 8, 9])('reads a version %i export', (exportVersion) => {
    const doc = {
      app: 'metri',
      exportVersion,
      data: { foodLogs: [{ date: '2026-03-02', meal: 'lunch', name: 'Rice', kcal: 195 }] },
    };
    expect(read(JSON.stringify(doc)).entries).toHaveLength(1);
  });

  it('answers version for a newer export and unreadable for anything else', () => {
    const newer = JSON.stringify({ app: 'metri', exportVersion: 99, data: {} });
    expect(readFoodFile(newer, TODAY)).toEqual({ ok: false, reason: 'version' });
    expect(readFoodFile(JSON.stringify({ entries: [] }), TODAY)).toEqual({
      ok: false,
      reason: 'unreadable',
    });
    expect(readFoodFile('{ not json', TODAY)).toEqual({ ok: false, reason: 'unreadable' });
  });
});

describe('planFoodImport', () => {
  const entry = (over: Partial<FoodEntry> = {}): FoodEntry => ({
    row: 2,
    date: '2026-03-02',
    meal: 'snack',
    name: 'Egg',
    grams: 50,
    kcal: 72,
    proteinG: 6,
    carbsG: 0,
    fatG: 5,
    fiberG: 0,
    foodId: null,
    ...over,
  });
  const fileOf = (entries: FoodEntry[], foods: FileFood[] = []): FoodFile => ({
    entries,
    invalidRows: [],
    foods,
    water: [],
    recipes: [],
    meals: [],
    favorites: [],
  });
  const counter = () => {
    let n = 0;
    return () => `new-${(n += 1)}`;
  };

  it('skips what the diary already holds, folded and rounded as stored', () => {
    const logged = [
      entryKey({ date: '2026-03-02', meal: 'snack', name: '  EGG ', grams: 50.04, kcal: 72.4 }),
    ];
    const plan = planFoodImport(
      fileOf([entry(), entry({ row: 3, meal: 'lunch' })]),
      logged,
      [],
      counter(),
    );
    expect(plan.skipped).toBe(1);
    expect(plan.entries.map((e) => e.row)).toEqual([3]);
  });

  // Two eggs logged one by one are two entries: collapsing them lost one on every round trip.
  it('counts copies: both identical entries land, and a re-import adds neither', () => {
    const twice = fileOf([entry(), entry({ row: 3 })]);
    expect(planFoodImport(twice, [], [], counter()).entries).toHaveLength(2);
    expect(planFoodImport(twice, [entryKey(entry())], [], counter()).entries).toHaveLength(1);
    const both = [entryKey(entry()), entryKey(entry())];
    expect(planFoodImport(twice, both, [], counter())).toMatchObject({ entries: [], skipped: 2 });
  });

  // The diary joins the same food in a meal into one entry (2026-12-10): an export taken while
  // the two eggs were two rows meets one "2 eggs" row on its way back, and must add nothing.
  it('skips what a meal holds joined into one entry, and lands only what it lacks', () => {
    const twice = fileOf([entry(), entry({ row: 3 })]);
    const joined = [entryKey(entry({ grams: 100, kcal: 144 }))];
    expect(planFoodImport(twice, joined, [], counter())).toMatchObject({ entries: [], skipped: 2 });
    // One egg in the meal: the second lands.
    const thrice = fileOf([entry(), entry({ row: 3 }), entry({ row: 4 })]);
    expect(planFoodImport(thrice, joined, [], counter())).toMatchObject({
      entries: [{ row: 4 }],
      skipped: 2,
    });
    // Another meal, or another food, holds none of it.
    const lunch = [entryKey(entry({ meal: 'lunch', grams: 100, kcal: 144 }))];
    expect(planFoodImport(twice, lunch, [], counter()).entries).toHaveLength(2);
    const ham = [entryKey(entry({ name: 'Ham', grams: 100, kcal: 144 }))];
    expect(planFoodImport(twice, ham, [], counter()).entries).toHaveLength(2);
    // A quick add has no amount to hold more of.
    const quick = fileOf([entry({ grams: null }), entry({ row: 3, grams: null })]);
    expect(
      planFoodImport(quick, [entryKey(entry({ grams: null, kcal: 144 }))], [], counter()).entries,
    ).toHaveLength(2);
  });

  it('counts the water the same way: two glasses land once, then never again', () => {
    const glass = { row: 2, date: '2026-03-02', ml: 250 };
    const twice = { ...fileOf([]), water: [glass, { ...glass, row: 3 }] };
    expect(planFoodImport(twice, [], [], counter()).water).toHaveLength(2);
    expect(planFoodImport(twice, [], [], counter(), [waterKey(glass)])).toMatchObject({
      water: [{ row: 3 }],
      waterSkipped: 1,
    });
  });

  it("reuses the lifter's own copy of a food, collapses the file's twins and relinks the entries", () => {
    const bar: FileFood = {
      id: 'f1',
      name: 'Protein bar',
      kcal: 350,
      proteinG: 30,
      carbsG: 40,
      fatG: 9,
      fiberG: 5,
      servingG: 60,
    };
    const file = fileOf(
      [
        entry({ foodId: 'f1' }),
        entry({ row: 3, name: 'Shake', foodId: 'f2' }),
        entry({ row: 4, name: 'Shake too', foodId: 'f3' }),
        entry({ row: 5, name: 'Chicken', foodId: FOODS[0].id }),
      ],
      [bar, { ...bar, id: 'f2', name: 'Shake' }, { ...bar, id: 'f3', name: 'shake' }],
    );
    const plan = planFoodImport(file, [], [{ ...bar, id: 'mine' }], counter());
    expect(plan.foods).toEqual([{ ...bar, id: 'new-1', name: 'Shake' }]);
    expect(plan.entries.map((e) => e.foodId)).toEqual(['mine', 'new-1', 'new-1', FOODS[0].id]);
  });

  // A file's names are read with their spaces collapsed; a stored one keeps what was typed
  // ("Protein  bar"), and the re-import of the lifter's own export doubled the food.
  it("finds the lifter's own food whatever spaces its stored name kept", () => {
    const bar: FileFood = {
      id: 'f1',
      name: 'Protein bar',
      kcal: 350,
      proteinG: 30,
      carbsG: 40,
      fatG: 9,
      fiberG: 5,
      servingG: 60,
    };
    const mine = { ...bar, id: 'mine', name: ' Protein  bar ' };
    const plan = planFoodImport(fileOf([entry({ foodId: 'f1' })], [bar]), [], [mine], counter());
    expect(plan.foods).toEqual([]);
    expect(plan.entries[0].foodId).toBe('mine');
  });
});

describe('rowSpans / dateSpan', () => {
  it('joins runs of rows, and counts the rows past the spans it lists', () => {
    expect(rowSpans([9, 4, 10, 11, 17], 'comma-point')).toEqual({ text: '4, 9–11, 17', more: 0 });
    expect(rowSpans([1, 3, 5, 7, 9, 11, 13, 14, 15], 'comma-point')).toEqual({
      text: '1, 3, 5, 7, 9, 11',
      more: 3,
    });
  });

  // With a decimal comma "4, 9" reads as four point nine: the rows are listed
  // with a semicolon there, and a row keeps the spreadsheet's own number.
  it('never comma-joins the rows where the decimal is a comma', () => {
    expect(rowSpans([9, 4, 10, 11, 17], 'point-comma').text).toBe('4; 9–11; 17');
    expect(rowSpans([1204, 1205, 1300], 'space-comma').text).toBe('1204–1205; 1300');
  });

  it('spans the first and last day', () => {
    expect(
      dateSpan([{ date: '2026-03-05' }, { date: '2026-01-02' }, { date: '2026-02-01' }]),
    ).toEqual({ from: '2026-01-02', to: '2026-03-05' });
    expect(dateSpan([])).toBeNull();
  });
});
