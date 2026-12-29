import { and, desc, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { foodFavorites } from '@/db/schema';
import { randomId } from '@/lib/crypto';

/**
 * The lifter's starred foods (a catalogue slug or an own food's id). LOCAL ONLY for now: the
 * table is not synced, so an unstar records no tombstone (`docs/sync.md`).
 */

/** Live query: every star, newest first — the order History lists them in. */
export const favoritesQuery = (userId: string) =>
  db
    .select({ foodId: foodFavorites.foodId })
    .from(foodFavorites)
    .where(eq(foodFavorites.userId, userId))
    .orderBy(desc(foodFavorites.createdAt));

/** Live query: the star on one food, as at most one row. */
export const favoriteQuery = (userId: string, foodId: string) =>
  db
    .select({ id: foodFavorites.id })
    .from(foodFavorites)
    .where(and(eq(foodFavorites.userId, userId), eq(foodFavorites.foodId, foodId)))
    .limit(1);

/** Star or unstar a food. Starring twice keeps the one star (unique per user and food). */
export const setFavorite = (userId: string, foodId: string, on: boolean): void => {
  if (on) {
    const now = new Date();
    db.insert(foodFavorites)
      .values({ id: randomId(), userId, foodId, createdAt: now, updatedAt: now })
      .onConflictDoNothing()
      .run();
    return;
  }
  db.delete(foodFavorites)
    .where(and(eq(foodFavorites.userId, userId), eq(foodFavorites.foodId, foodId)))
    .run();
};
