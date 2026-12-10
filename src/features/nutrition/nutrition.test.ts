import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { customFoods, foodLogs, syncDeletions, users } from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

import { byMeal, progress, scale, sumTotals } from './diary';
import { foodDocs } from './food-docs';
import { recentFoods } from './food-log';
import { FOOD_CATEGORIES, fromCatalog, searchFoods, sortFoods, type Food } from './foods';
import { FOODS } from './foods.data';
import { MEAL_SEEDS, mealById, mealIngredients, mealTotals } from './meals';
import { PLAN_SEEDS, planMeals, planTotals } from './plans';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));

const { db } = await import('@/db/client');
const repo = await import('./food-log.repo');

const U = 'u-1';
const RICE = { kcal: 365, proteinG: 7.1, carbsG: 80, fatG: 0.7, fiberG: 1.3 };

describe('scale', () => {
  it('scales per-100 g values to the amount eaten', () => {
    expect(scale(RICE, 50)).toEqual({
      kcal: 183,
      proteinG: 3.6,
      carbsG: 40,
      fatG: 0.4,
      fiberG: 0.7,
    });
    expect(scale(RICE, 100)).toEqual({ ...RICE, kcal: 365 });
  });

  it('treats a negative amount as nothing eaten', () => {
    expect(scale(RICE, -20).kcal).toBe(0);
  });
});

describe('sumTotals / byMeal', () => {
  it('adds entries without floating-point drift', () => {
    const t = sumTotals([scale(RICE, 50), scale(RICE, 50), scale(RICE, 33)]);
    expect(t.kcal).toBe(183 + 183 + 120);
    expect(t.proteinG).toBe(Math.round((3.6 + 3.6 + 2.3) * 10) / 10);
  });

  it('is all zeros for an empty day', () => {
    expect(sumTotals([])).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 });
  });

  it('keeps every meal present, even the empty ones', () => {
    const grouped = byMeal([{ meal: 'lunch' as const, id: 1 }]);
    expect(Object.keys(grouped)).toEqual(['breakfast', 'lunch', 'dinner', 'snack', 'other']);
    expect(grouped.lunch).toHaveLength(1);
    expect(grouped.dinner).toEqual([]);
  });

  // A synced row from a newer build may name a meal this one does not know: it was still eaten.
  it('files a meal it does not know under Other rather than losing it', () => {
    const grouped = byMeal([{ meal: 'brunch' as unknown as 'other', id: 1 }]);
    expect(grouped.other).toHaveLength(1);
  });

  // `out[meal] ?? out.other` found Object's own `constructor` and threw on its push.
  it("files a meal named like an object's own key under Other too", () => {
    const grouped = byMeal([
      { meal: 'constructor' as unknown as 'other', id: 1 },
      { meal: 'toString' as unknown as 'other', id: 2 },
    ]);
    expect(grouped.other.map((e) => e.id)).toEqual([1, 2]);
  });
});

describe('progress', () => {
  it.each<[number, number | null, number]>([
    [1000, 2000, 0.5],
    [2500, 2000, 1],
    [500, null, 0],
    [500, 0, 0],
  ])('%i of %s → %f', (value, target, expected) => {
    expect(progress(value, target)).toBe(expected);
  });
});

describe('searchFoods', () => {
  const es: Food[] = FOODS.map((f) => fromCatalog(f, 'es'));
  const en: Food[] = FOODS.map((f) => fromCatalog(f, 'en'));

  it('finds accented names from an unaccented query, and the reverse', () => {
    expect(searchFoods(es, 'platano')[0]?.id).toBe('banana');
    expect(searchFoods(es, 'plátano')[0]?.id).toBe('banana');
  });

  it('ranks names starting with the query first', () => {
    const ids = searchFoods(en, 'rice').map((f) => f.id);
    expect(ids).toContain('rice-white-raw');
    expect(ids).toContain('rice-brown-cooked');
  });

  it('requires every word to match', () => {
    const ids = searchFoods(en, 'chicken raw').map((f) => f.id);
    expect(ids).toEqual(expect.arrayContaining(['chicken-breast-raw', 'chicken-thigh-raw']));
    expect(ids).not.toContain('chicken-breast-cooked');
  });

  it('returns nothing for a blank query', () => {
    expect(searchFoods(en, '   ')).toEqual([]);
  });

  const food = (id: string, name: string, source: Food['source'] = 'catalog'): Food => ({
    id,
    name,
    source,
    servingG: 100,
    ...RICE,
  });

  it('puts the name that is the query first, then names starting with it', () => {
    const foods = [food('a', 'Apple juice'), food('b', 'Pineapple'), food('c', 'Apple')];
    expect(searchFoods(foods, 'apple').map((f) => f.id)).toEqual(['c', 'a', 'b']);
  });

  // A word typed is a word: "agua" listed Aguacate first, "water" Watermelon.
  it('puts a name starting with the word whole before one starting with a longer word', () => {
    const agua = [food('avocado', 'Aguacate'), food('tonic', 'Agua tónica')];
    expect(searchFoods(agua, 'agua').map((f) => f.id)).toEqual(['tonic', 'avocado']);
    const water = [food('melon', 'Watermelon'), food('tonic', 'Water, tonic')];
    expect(searchFoods(water, 'water').map((f) => f.id)).toEqual(['tonic', 'melon']);
  });

  it('ranks a later word starting with the query over a match inside a word', () => {
    const foods = [food('a', 'Licorice'), food('b', 'Brown rice, cooked')];
    expect(searchFoods(foods, 'rice').map((f) => f.id)).toEqual(['b', 'a']);
  });

  it("puts the lifter's own food first among equal matches", () => {
    const foods = [food('cat', 'Oats, dry'), food('mine', 'Oats, dry', 'custom')];
    expect(searchFoods(foods, 'oats').map((f) => f.id)).toEqual(['mine', 'cat']);
  });
});

describe('sortFoods', () => {
  it("lists the lifter's own foods first, then A to Z ignoring accents", () => {
    const foods: Food[] = [
      { ...fromCatalog(FOODS[0], 'es'), id: 'z', name: 'Zanahoria' },
      { ...fromCatalog(FOODS[0], 'es'), id: 'a', name: 'Átun' },
      { ...fromCatalog(FOODS[0], 'es'), id: 'm', name: 'Mi licuado', source: 'custom' },
      { ...fromCatalog(FOODS[0], 'es'), id: 'b', name: 'Arroz' },
    ];
    expect(sortFoods(foods).map((f) => f.id)).toEqual(['m', 'b', 'a', 'z']);
  });
});

describe('catalogue integrity', () => {
  it('has unique ids — they are written into food_logs', () => {
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length);
  });

  it('names every food in both languages', () => {
    expect(FOODS.filter((f) => !f.en.trim() || !f.es.trim()).map((f) => f.id)).toEqual([]);
  });

  it('has calories roughly consistent with its macros', () => {
    // Atwater, with fibre at ~2 kcal/g rather than 4 — it is only partly
    // available, and USDA's own kcal accounts for that. Ignoring it makes
    // high-fibre foods (cinnamon is 53 g/100 g) look wrong when they are not.
    // Alcohol carries 7 kcal/g that no macro column holds, so beer is exempt.
    const off = FOODS.filter((f) => f.id !== 'beer').filter((f) => {
      const available = Math.max(0, f.carbsG - f.fiberG);
      const atwater = f.proteinG * 4 + available * 4 + f.fiberG * 2 + f.fatG * 9;
      return Math.abs(atwater - f.kcal) > Math.max(25, f.kcal * 0.15);
    });
    expect(off.map((f) => f.id)).toEqual([]);
  });
});

describe('food log repo', () => {
  const entry = (over: Partial<Parameters<typeof repo.addEntry>[1]> = {}) => ({
    date: '2026-09-20',
    meal: 'lunch' as const,
    foodId: 'rice-white-raw',
    name: 'White rice, raw',
    grams: 80,
    ...scale(RICE, 80),
    ...over,
  });

  beforeEach(() => {
    for (const t of [foodLogs, customFoods, syncDeletions, users]) db.delete(t).run();
    db.insert(users).values({ id: U, email: null, authKind: 'local' }).run();
  });

  it('stores the snapshot, so a later catalogue change cannot rewrite history', () => {
    repo.addEntry(U, entry());
    const [row] = repo.dayEntriesQuery(U, '2026-09-20').all();
    expect(row).toMatchObject({ grams: 80, kcal: 292, foodId: 'rice-white-raw' });
  });

  it('accepts a quick-add with no food and no weight', () => {
    repo.addEntry(U, entry({ foodId: null, grams: null, name: 'Tacos', kcal: 650 }));
    expect(repo.dayEntriesQuery(U, '2026-09-20').all()[0]).toMatchObject({
      foodId: null,
      grams: null,
      kcal: 650,
    });
  });

  it('only returns the requested day', () => {
    repo.addEntry(U, entry());
    repo.addEntry(U, entry({ date: '2026-09-19' }));
    expect(repo.dayEntriesQuery(U, '2026-09-20').all()).toHaveLength(1);
  });

  it('tombstones a deleted entry for sync', () => {
    const row = repo.addEntry(U, entry());
    repo.removeEntry(row);
    expect(repo.dayEntriesQuery(U, '2026-09-20').all()).toEqual([]);
    expect(db.select().from(syncDeletions).all()).toMatchObject([
      { tableName: 'food_logs', rowId: row.id },
    ]);
  });

  // Owner's report, 2026-12-10: two slices of pizza logged one at a time read as two rows.
  describe('the same food twice in a meal', () => {
    const slice = (over: Partial<Parameters<typeof repo.addEntry>[1]> = {}) =>
      entry({
        foodId: 'pizza',
        name: 'Pizza',
        grams: 107,
        unitG: 107,
        ...scale(RICE, 107),
        ...over,
      });

    it('grows the entry the meal already holds, counted in the same unit', () => {
      const first = repo.logEntry(U, slice());
      db.update(foodLogs)
        .set({ updatedAt: new Date(1_000) })
        .where(eq(foodLogs.id, first.row.id))
        .run();
      const second = repo.logEntry(U, slice());

      expect(first.joined).toBe(false);
      expect(second.joined).toBe(true);
      const rows = repo.dayEntriesQuery(U, '2026-09-20').all();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: first.row.id,
        grams: 214,
        unitG: 107,
        ...sumTotals([scale(RICE, 107), scale(RICE, 107)]),
      });
      // Stamped, so sync carries the larger amount.
      expect(rows[0].updatedAt.getTime()).toBeGreaterThan(1_000);
    });

    it('keeps variants apart: another meal, day, unit or food, and every quick add', () => {
      repo.addEntry(U, slice());
      repo.addEntry(U, slice({ meal: 'dinner' }));
      repo.addEntry(U, slice({ date: '2026-09-21' }));
      repo.addEntry(U, slice({ grams: 100, unitG: 1 }));
      repo.addEntry(U, slice({ foodId: 'pizza-pepperoni' }));
      repo.addEntry(U, entry({ foodId: null, grams: null, name: 'Tacos' }));
      repo.addEntry(U, entry({ foodId: null, grams: null, name: 'Tacos' }));
      expect(repo.dayEntriesQuery(U, '2026-09-20').all()).toHaveLength(6);
    });

    // Nobody's row but the lifter's: sync can hold another account's.
    it("never grows another lifter's entry", () => {
      db.insert(users).values({ id: 'u-2', email: null, authKind: 'local' }).run();
      repo.addEntry('u-2', slice());
      expect(repo.logEntry(U, slice()).joined).toBe(false);
    });

    it('joins the foods a meal idea logs into what the meal holds, in one transaction', () => {
      repo.addEntry(U, slice({ unitG: null }));
      repo.addMealEntries(U, {
        date: '2026-09-20',
        meal: 'lunch',
        items: [slice({ unitG: null }), slice({ foodId: 'salad', name: 'Salad', unitG: null })],
      });
      expect(
        repo
          .dayEntriesQuery(U, '2026-09-20')
          .all()
          .map((e) => [e.name, e.grams]),
      ).toEqual([
        ['Pizza', 214],
        ['Salad', 107],
      ]);
    });

    // Rows logged before entries joined read as one (`groupEntries`); saved, they become one.
    it('saves rows read as one into one, tombstoning the rest', () => {
      const a = repo.addEntry(U, slice());
      // A second row of it, as an older build or another device wrote it.
      db.insert(foodLogs)
        .values({ ...a, id: 'legacy', unitG: null })
        .run();

      repo.saveEntry(
        { ...a, grams: 214, ...sumTotals([a, a]), merged: ['legacy'] },
        { meal: 'dinner' },
      );
      const rows = db.select().from(foodLogs).all();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ id: a.id, meal: 'dinner', grams: 214, unitG: 107 });
      expect(db.select().from(syncDeletions).all()).toMatchObject([
        { tableName: 'food_logs', rowId: 'legacy' },
      ]);
    });

    it('removes an entry with the rows read into it, each tombstoned', () => {
      const a = repo.addEntry(U, slice());
      db.insert(foodLogs)
        .values({ ...a, id: 'legacy' })
        .run();
      repo.removeEntry({ id: a.id, merged: ['legacy'] });
      expect(db.select().from(foodLogs).all()).toEqual([]);
      expect(
        db
          .select()
          .from(syncDeletions)
          .all()
          .map((d) => d.rowId)
          .sort(),
      ).toEqual([a.id, 'legacy'].sort());
    });
  });

  it('lists recent foods once each, newest first, skipping quick-adds', () => {
    repo.addEntry(U, entry({ foodId: 'banana', grams: 120 }));
    repo.addEntry(U, entry({ foodId: null, grams: null }));
    repo.addEntry(U, entry({ foodId: 'banana', grams: 90 }));
    repo.addEntry(U, entry({ foodId: 'egg-whole', grams: 100 }));

    const recent = recentFoods(repo.recentEntriesQuery(U, 12).all(), 12);
    expect(recent.map((r) => r.foodId).sort()).toEqual(['banana', 'egg-whole']);
    // Never more foods than asked for.
    expect(recentFoods(repo.recentEntriesQuery(U, 1).all(), 1)).toHaveLength(1);
  });

  // Three slices in one entry: History offers ONE slice, so its + joins the same entry.
  it('offers a food counted in a unit at one of that unit, else the grams last logged', () => {
    expect(
      recentFoods(
        [
          { foodId: 'pizza', grams: 321, unitG: 107 },
          { foodId: 'rice', grams: 150, unitG: 1 },
          { foodId: 'oats', grams: 60, unitG: null },
        ],
        12,
      ),
    ).toEqual([
      { foodId: 'pizza', grams: 107 },
      { foodId: 'rice', grams: 150 },
      { foodId: 'oats', grams: 60 },
    ]);
  });

  // Twenty nuts at 0.5 g each: History offered the whole 10 g, whose + never joined the nuts.
  it('offers one of a unit lighter than a gram, not the whole amount', () => {
    expect(recentFoods([{ foodId: 'pecans', grams: 10, unitG: 0.5 }], 12)).toEqual([
      { foodId: 'pecans', grams: 0.5 },
    ]);
  });

  it('changes an entry in place and stamps it for sync', () => {
    const row = repo.addEntry(U, entry());
    db.update(foodLogs)
      .set({ updatedAt: new Date(1_000) })
      .where(eq(foodLogs.id, row.id))
      .run();

    repo.updateEntry(row.id, { meal: 'dinner', grams: 160, ...scale(RICE, 160) });

    const [after] = repo.dayEntriesQuery(U, '2026-09-20').all();
    expect(after).toMatchObject({ id: row.id, meal: 'dinner', grams: 160, kcal: 584 });
    expect(after.createdAt).toEqual(row.createdAt);
    expect(after.updatedAt.getTime()).toBeGreaterThan(1_000);
  });

  it("corrects an own food's label without touching what was logged from it", () => {
    const label = {
      name: 'Licuado',
      kcal: 90,
      proteinG: 8,
      carbsG: 10,
      fatG: 2,
      fiberG: 1,
      servingG: 300,
    };
    const food = repo.createCustomFood(U, label);
    repo.addEntry(U, entry({ foodId: food.id, name: food.name, grams: 300, ...scale(label, 300) }));

    repo.updateCustomFood(food.id, { ...label, name: 'Licuado verde', kcal: 120 });

    expect(repo.customFoodQuery(U, food.id).all()).toMatchObject([
      { name: 'Licuado verde', kcal: 120, servingG: 300 },
    ]);
    expect(repo.dayEntriesQuery(U, '2026-09-20').all()[0]).toMatchObject({
      name: 'Licuado',
      kcal: 270,
    });
  });

  // Sync can hold another account's rows: an id alone must not open someone else's food.
  it("reads one own food by id, and nobody else's", () => {
    db.insert(users).values({ id: 'u-2', email: null, authKind: 'local' }).run();
    const theirs = repo.createCustomFood('u-2', {
      name: 'Theirs',
      kcal: 100,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      servingG: 100,
    });
    expect(repo.customFoodQuery(U, theirs.id).all()).toEqual([]);
    expect(repo.customFoodQuery('u-2', theirs.id).all()).toHaveLength(1);
  });

  it('keeps logged entries when the custom food behind them is deleted', () => {
    const food = repo.createCustomFood(U, {
      name: 'Licuado',
      kcal: 90,
      proteinG: 8,
      carbsG: 10,
      fatG: 2,
      fiberG: 1,
      servingG: 300,
    });
    repo.addEntry(U, entry({ foodId: food.id, name: food.name }));

    repo.deleteCustomFood(food.id);

    expect(db.select().from(customFoods).where(eq(customFoods.userId, U)).all()).toEqual([]);
    expect(repo.dayEntriesQuery(U, '2026-09-20').all()).toHaveLength(1);
  });
});

describe('meal ideas', () => {
  it('every ingredient points at a food that exists', () => {
    const ids = new Set(FOODS.map((f) => f.id));
    const broken = MEAL_SEEDS.flatMap((m) =>
      m.ingredients.filter((i) => !ids.has(i.foodId)).map((i) => `${m.id} → ${i.foodId}`),
    );
    expect(broken).toEqual([]);
  });

  it('has unique ids and both languages', () => {
    expect(new Set(MEAL_SEEDS.map((m) => m.id)).size).toBe(MEAL_SEEDS.length);
    expect(MEAL_SEEDS.filter((m) => !m.en.trim() || !m.es.trim())).toEqual([]);
  });

  it('gives every meal at least one slot and real ingredients', () => {
    expect(MEAL_SEEDS.filter((m) => !m.slots.length || m.ingredients.length < 2)).toEqual([]);
  });

  it('totals a meal from its ingredients', () => {
    const meal = mealById('avocado-egg-toast')!;
    const parts = mealIngredients(meal);
    expect(parts).toHaveLength(4);
    expect(mealTotals(meal).kcal).toBe(parts.reduce((s, p) => s + p.totals.kcal, 0));
  });

  it('keeps vegan meals free of animal products', () => {
    const animal = new Set(
      FOODS.filter((f) => f.category === 'protein' || f.category === 'dairy').map((f) => f.id),
    );
    // Plant milks live in the dairy aisle, so they are named rather than inferred.
    const plant = new Set(['soymilk', 'almond-milk', 'coconut-milk']);
    const offenders = MEAL_SEEDS.filter((m) => m.vegan).flatMap((m) =>
      m.ingredients
        .filter((i) => animal.has(i.foodId) && !plant.has(i.foodId))
        .map((i) => `${m.id} → ${i.foodId}`),
    );
    expect(offenders).toEqual([]);
  });

  it('every meal lands in a sane calorie range for a plate', () => {
    const odd = MEAL_SEEDS.filter((m) => {
      const kcal = mealTotals(m).kcal;
      return kcal < 200 || kcal > 1200;
    }).map((m) => `${m.id}:${mealTotals(m).kcal}`);
    expect(odd).toEqual([]);
  });
});

describe('day plans', () => {
  it('every plan meal resolves', () => {
    const broken = PLAN_SEEDS.flatMap((p) =>
      p.meals.filter((m) => !mealById(m.mealId)).map((m) => `${p.id} → ${m.mealId}`),
    );
    expect(broken).toEqual([]);
  });

  it('has unique ids, both languages and a description', () => {
    expect(new Set(PLAN_SEEDS.map((p) => p.id)).size).toBe(PLAN_SEEDS.length);
    expect(
      PLAN_SEEDS.filter((p) => !p.en.trim() || !p.es.trim() || !p.descriptionEs.trim()),
    ).toEqual([]);
  });

  it('a vegan plan only uses vegan meals', () => {
    const offenders = PLAN_SEEDS.filter((p) => p.vegan).flatMap((p) =>
      planMeals(p)
        .filter(({ meal }) => !meal.vegan)
        .map(({ meal }) => `${p.id} → ${meal.id}`),
    );
    expect(offenders).toEqual([]);
  });

  it('adds up to a plausible day, and to the sum of its meals', () => {
    for (const plan of PLAN_SEEDS) {
      const totals = planTotals(plan);
      expect(totals.kcal).toBe(
        planMeals(plan).reduce((s, { meal }) => s + mealTotals(meal).kcal, 0),
      );
      expect(totals.kcal).toBeGreaterThan(1200);
      expect(totals.kcal).toBeLessThan(4000);
      // A day of examples should still be protein-led, or it teaches the wrong thing.
      expect(totals.proteinG).toBeGreaterThan(80);
    }
  });
});

describe('food docs', () => {
  it('writes one page per category, in both languages, with the same ids', () => {
    const en = foodDocs('en');
    const es = foodDocs('es');
    expect(en.map((d) => d.id)).toEqual(es.map((d) => d.id));
    expect(en).toHaveLength(FOOD_CATEGORIES.length);
  });

  it('lists every catalogue food exactly once across the pages', () => {
    const body = foodDocs('en')
      .map((d) => d.body)
      .join('\n');
    const linked = [...body.matchAll(/\]\(\/food\/([a-z0-9-]+)\)/g)].map((m) => m[1]);
    expect(new Set(linked).size).toBe(linked.length);
    expect(linked.sort()).toEqual(FOODS.map((f) => f.id).sort());
  });

  it('names foods in the page language', () => {
    expect(foodDocs('es').some((d) => d.body.includes('Aguacate'))).toBe(true);
    expect(foodDocs('en').some((d) => d.body.includes('Avocado'))).toBe(true);
  });
});
