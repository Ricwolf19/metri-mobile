import { and, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { customFoods, foodSources, type CustomFood, type FoodSource } from '@/db/schema';
import { randomId } from '@/lib/crypto';
import { fold } from '@/lib/text';

import { lookupCodes } from './barcode';
import { linkBarcode, ownFoodByCodesQuery } from './barcode.repo';
import { createCustomFood } from './food-log.repo';
import type { OnlineFood, OnlineFoodDetail } from './online/types';
import { MAX_NAME } from './online/types';

/**
 * A picked online food becomes one of the lifter's OWN foods (`custom_foods`), so it is found
 * offline from then on, logs offline, and every reader of own foods — the search, History, the
 * detail, the exports — knows it unchanged. `food_sources` (local only) remembers where it came
 * from, so the same pick finds it again instead of saving a copy, and its detail credits the
 * source.
 */

/** The name it is saved under: the brand after it, unless the name says it already
 * ("Big Mac (McDonald's)", but "Coca-Cola Sin Azúcar" as it is), so the search finds both. */
export const onlineFoodName = (food: Pick<OnlineFood, 'name' | 'brand'>): string => {
  const brand = food.brand?.trim();
  const plain = (s: string) => fold(s).replace(/[^a-z0-9]/g, '');
  const name =
    brand && !plain(food.name).includes(plain(brand)) ? `${food.name} (${brand})` : food.name;
  return name.slice(0, MAX_NAME);
};

/** The serving saved: the source's own, else 100 g. */
const servingOf = (detail: OnlineFoodDetail): number =>
  detail.servingG != null && detail.servingG > 0 ? Math.round(detail.servingG * 10) / 10 : 100;

/** Live query: where one of the lifter's own foods came from, when an online search saved it. */
export const foodSourceQuery = (userId: string, customFoodId: string) =>
  db
    .select({ source: foodSources.source })
    .from(foodSources)
    .where(and(eq(foodSources.userId, userId), eq(foodSources.customFoodId, customFoodId)))
    .limit(1);

/** `ref` of `source` now finds `customFoodId` (a link to a food that is gone is repointed). */
const linkSource = (userId: string, source: FoodSource, ref: string, customFoodId: string) => {
  const now = new Date();
  db.insert(foodSources)
    .values({
      id: randomId(),
      userId,
      customFoodId,
      source,
      externalId: ref,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [foodSources.userId, foodSources.source, foodSources.externalId],
      set: { customFoodId, updatedAt: now },
    })
    .run();
};

/** The lifter's own food this pick already saved, through its link; a link to a food that is
 * gone finds nothing. */
const linkedFood = (userId: string, source: FoodSource, ref: string): CustomFood | null =>
  db
    .select({ food: customFoods })
    .from(foodSources)
    .innerJoin(customFoods, eq(customFoods.id, foodSources.customFoodId))
    .where(
      and(
        eq(foodSources.userId, userId),
        eq(customFoods.userId, userId),
        eq(foodSources.source, source),
        eq(foodSources.externalId, ref),
      ),
    )
    .limit(1)
    .all()[0]?.food ?? null;

/** Same per 100 g, to the tenth a label is read to. */
const sameLabel = (food: CustomFood, detail: OnlineFoodDetail): boolean => {
  const p = detail.per100;
  return (
    Math.abs(food.kcal - p.kcal) < 0.5 &&
    Math.abs(food.proteinG - p.proteinG) < 0.05 &&
    Math.abs(food.carbsG - p.carbsG) < 0.05 &&
    Math.abs(food.fatG - p.fatG) < 0.05
  );
};

/**
 * Save `food` (with its per-100 `detail`) as one of `userId`'s own foods and return it — or the
 * one already saved for it, found in this order: its link (`food_sources`), then for a package
 * the own food carrying its barcode (`food_barcodes`, made from a scan), then an own food of the
 * same name and label (a link lost to an import). Whichever is found is linked, so the next pick
 * finds it first. A package's barcode is linked too, so the scanner finds the saved food. One
 * transaction.
 */
export const saveOnlineFood = (
  userId: string,
  food: OnlineFood,
  detail: OnlineFoodDetail,
): CustomFood =>
  db.transaction(() => {
    const linked = linkedFood(userId, food.source, food.ref);
    if (linked) return linked;

    const codes = food.source === 'off' ? lookupCodes(food.ref) : [];
    const name = onlineFoodName(food);
    const found =
      ownFoodByCodesQuery(userId, codes).all()[0]?.food ??
      db
        .select()
        .from(customFoods)
        .where(and(eq(customFoods.userId, userId), eq(customFoods.name, name)))
        .all()
        .find((own) => sameLabel(own, detail)) ??
      null;

    const saved =
      found ??
      createCustomFood(userId, {
        name,
        ...detail.per100,
        servingG: servingOf(detail),
      });
    linkSource(userId, food.source, food.ref, saved.id);
    if (!found && codes[0]) linkBarcode(userId, codes[0], saved.id);
    return saved;
  });
