import { beforeEach, describe, expect, it, vi } from 'vitest';

import { customFoods, foodBarcodes, foodSources } from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

import type { OnlineFood, OnlineFoodDetail } from './online/types';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));
// A delete of a synced table records a tombstone; nothing here is about sync.
vi.mock('@/features/sync/tombstones', () => ({ recordDeletion: () => {} }));

const { db } = await import('@/db/client');
const { foodSourceQuery, onlineFoodName, saveOnlineFood } = await import('./online-foods.repo');
const { createFoodWithCode, ownFoodByCodesQuery } = await import('./barcode.repo');
const { createCustomFood, customFoodsQuery, deleteCustomFood } = await import('./food-log.repo');

const A = 'u-a';
const B = 'u-b';

/** A FatSecret pick, as saved before 2026-12-21: its rows are stored text and still read. */
const BIG_MAC: OnlineFood = {
  source: 'fatsecret',
  ref: '6779',
  name: 'Big Mac',
  brand: "McDonald's",
  restaurant: true,
  amount: { grams: null, text: '1 sandwich' },
  kcal: 590,
  macros: { proteinG: 25, carbsG: 46, fatG: 34 },
  per100: null,
  servingG: null,
};
const BIG_MAC_100: OnlineFoodDetail = {
  per100: { kcal: 269.4, proteinG: 11.4, carbsG: 21, fatG: 15.5, fiberG: 1.4 },
  servingG: 219,
};

const CHICKEN: OnlineFood = {
  source: 'usda',
  ref: '6779',
  name: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted',
  brand: null,
  restaurant: false,
  amount: { grams: 100, text: '100 g' },
  kcal: 165,
  macros: { proteinG: 31, carbsG: 0, fatG: 3.6 },
  per100: null,
  servingG: null,
};
const CHICKEN_100: OnlineFoodDetail = {
  per100: { kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6, fiberG: 0 },
  servingG: 100,
};

const YOGURT: OnlineFood = {
  source: 'off',
  ref: '7502209113275',
  name: 'Yogur Griego',
  brand: 'onei',
  restaurant: false,
  amount: { grams: 150, text: null },
  kcal: 177,
  macros: { proteinG: 15, carbsG: 9, fatG: 9 },
  per100: { kcal: 118, proteinG: 10, carbsG: 6, fatG: 6, fiberG: 0 },
  servingG: 150,
};
const YOGURT_100: OnlineFoodDetail = { per100: YOGURT.per100!, servingG: 150 };

const ownFoods = (userId: string) => customFoodsQuery(userId).all();

beforeEach(() => {
  db.delete(foodSources).run();
  db.delete(foodBarcodes).run();
  db.delete(customFoods).run();
});

describe('onlineFoodName', () => {
  it('puts the brand after the name, unless the name says it already', () => {
    expect(onlineFoodName(BIG_MAC)).toBe("Big Mac (McDonald's)");
    expect(onlineFoodName({ name: 'Coca-Cola Sin Azúcar', brand: 'Coca-Cola' })).toBe(
      'Coca-Cola Sin Azúcar',
    );
    expect(onlineFoodName({ name: 'Chicken Breast', brand: null })).toBe('Chicken Breast');
  });
});

describe('saveOnlineFood', () => {
  it('saves a pick as the lifter’s own food, per 100 g with its serving', () => {
    const saved = saveOnlineFood(A, BIG_MAC, BIG_MAC_100);
    expect(saved).toMatchObject({
      userId: A,
      name: "Big Mac (McDonald's)",
      kcal: 269.4,
      proteinG: 11.4,
      carbsG: 21,
      fatG: 15.5,
      fiberG: 1.4,
      servingG: 219,
    });
    expect(foodSourceQuery(A, saved.id).all()).toEqual([{ source: 'fatsecret' }]);
  });

  it('finds the same pick again instead of saving a copy', () => {
    const first = saveOnlineFood(A, BIG_MAC, BIG_MAC_100);
    const again = saveOnlineFood(A, BIG_MAC, BIG_MAC_100);
    expect(again.id).toBe(first.id);
    expect(ownFoods(A)).toHaveLength(1);
  });

  it('keeps each lifter’s own copy', () => {
    const mine = saveOnlineFood(A, BIG_MAC, BIG_MAC_100);
    const theirs = saveOnlineFood(B, BIG_MAC, BIG_MAC_100);
    expect(theirs.id).not.toBe(mine.id);
    expect([ownFoods(A).length, ownFoods(B).length]).toEqual([1, 1]);
  });

  it('links a package’s barcode, so the scanner finds the saved food', () => {
    const saved = saveOnlineFood(A, YOGURT, YOGURT_100);
    expect(ownFoodByCodesQuery(A, ['7502209113275']).all()[0]?.food.id).toBe(saved.id);
  });

  it('finds the own food a scan made from the same package', () => {
    const scanned = createFoodWithCode(
      A,
      { name: 'Mi yogur', kcal: 120, proteinG: 10, carbsG: 6, fatG: 6, fiberG: 0, servingG: 150 },
      '7502209113275',
    );
    expect(saveOnlineFood(A, YOGURT, YOGURT_100).id).toBe(scanned.id);
    expect(ownFoods(A)).toHaveLength(1);
  });

  it('finds an own food of the same name and label when the link was lost (an import)', () => {
    const imported = createCustomFood(A, {
      name: "Big Mac (McDonald's)",
      ...BIG_MAC_100.per100,
      servingG: 219,
    });
    expect(saveOnlineFood(A, BIG_MAC, BIG_MAC_100).id).toBe(imported.id);
    // Linked now: found first next time.
    expect(foodSourceQuery(A, imported.id).all()).toHaveLength(1);
  });

  it('never takes an own food of the same name with another label', () => {
    const own = createCustomFood(A, {
      name: "Big Mac (McDonald's)",
      kcal: 300,
      proteinG: 12,
      carbsG: 20,
      fatG: 18,
      fiberG: 1,
      servingG: 200,
    });
    expect(saveOnlineFood(A, BIG_MAC, BIG_MAC_100).id).not.toBe(own.id);
  });

  it('saves it again once the saved food was deleted, its link with it', () => {
    const first = saveOnlineFood(A, BIG_MAC, BIG_MAC_100);
    deleteCustomFood(first.id);
    expect(db.select().from(foodSources).all()).toEqual([]);
    const again = saveOnlineFood(A, BIG_MAC, BIG_MAC_100);
    expect(again.id).not.toBe(first.id);
    expect(ownFoods(A)).toHaveLength(1);
  });

  it('repoints a link left behind by a food that is gone', () => {
    const first = saveOnlineFood(A, BIG_MAC, BIG_MAC_100);
    // A wipe that skipped the link table (a full-backup import's own replace).
    db.delete(customFoods).run();
    const again = saveOnlineFood(A, BIG_MAC, BIG_MAC_100);
    expect(again.id).not.toBe(first.id);
    expect(foodSourceQuery(A, again.id).all()).toEqual([{ source: 'fatsecret' }]);
  });

  // Owner's decision, 2026-12-21: USDA replaced FatSecret; a source is part of the link, so an
  // fdcId that happens to equal an old FatSecret food_id never finds the FatSecret food.
  it('saves a USDA pick under its own source, beside an old FatSecret link with the same id', () => {
    const old = saveOnlineFood(A, BIG_MAC, BIG_MAC_100);
    const chicken = saveOnlineFood(A, CHICKEN, CHICKEN_100);
    expect(chicken.id).not.toBe(old.id);
    expect(chicken).toMatchObject({ kcal: 165, proteinG: 31, servingG: 100 });
    expect(foodSourceQuery(A, chicken.id).all()).toEqual([{ source: 'usda' }]);
    expect(foodSourceQuery(A, old.id).all()).toEqual([{ source: 'fatsecret' }]);
    expect(saveOnlineFood(A, BIG_MAC, BIG_MAC_100).id).toBe(old.id);
  });
});
