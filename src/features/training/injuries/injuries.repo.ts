import { and, asc, desc, eq, gte, isNull, min, or, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  exercises,
  injuries,
  injuryUpdates,
  type Injury,
  type InjuryRegion,
  type InjurySide,
  type InjuryTrend,
  type InjuryUpdate,
} from '@/db/schema';
import { randomId } from '@/lib/crypto';

import { hasSides } from './regions';

/*
 * The lifter's problems and their updates (owner's call, 2026-12-10). Local only
 * (never in SYNC_TABLES: a synced table ships web-first), owner-scoped on every
 * read and write, carried by the training export. Every write stamps `updatedAt`.
 */

/** Every problem of the lifter: the active ones first (oldest first), then the past, newest first. */
export const injuriesQuery = (userId: string) =>
  db
    .select()
    .from(injuries)
    .where(eq(injuries.userId, userId))
    .orderBy(
      sql`${injuries.resolvedOn} IS NOT NULL`,
      sql`CASE WHEN ${injuries.resolvedOn} IS NULL THEN ${injuries.startedOn} END ASC`,
      desc(injuries.resolvedOn),
      desc(injuries.startedOn),
      asc(injuries.createdAt),
    );

/** The active problems, oldest first: what the locks answer to. */
export const activeInjuriesQuery = (userId: string) =>
  db
    .select({
      id: injuries.id,
      region: injuries.region,
      side: injuries.side,
      startedOn: injuries.startedOn,
    })
    .from(injuries)
    .where(and(eq(injuries.userId, userId), isNull(injuries.resolvedOn)))
    .orderBy(asc(injuries.startedOn), asc(injuries.createdAt));

/** One problem, the owner's only (the route is deep-linkable). */
export const injuryQuery = (userId: string, id: string) =>
  db
    .select()
    .from(injuries)
    .where(and(eq(injuries.id, id), eq(injuries.userId, userId)));

/** A problem's updates, newest first. */
export const injuryUpdatesQuery = (userId: string, injuryId: string) =>
  db
    .select()
    .from(injuryUpdates)
    .where(and(eq(injuryUpdates.injuryId, injuryId), eq(injuryUpdates.userId, userId)))
    .orderBy(desc(injuryUpdates.date), desc(injuryUpdates.createdAt));

/** The lifter's own exercises with what a lock reads of them (their muscles). */
export const customExerciseRegionsQuery = (userId: string) =>
  db
    .select({
      id: exercises.id,
      primaryMuscles: exercises.primaryMuscles,
      category: exercises.category,
    })
    .from(exercises)
    .where(eq(exercises.userId, userId));

export const getInjury = (userId: string, id: string): Injury | null =>
  injuryQuery(userId, id).all()[0] ?? null;

/** A pain score as stored: a whole number from 0 to 10. */
export const clampPain = (pain: number): number =>
  Number.isFinite(pain) ? Math.min(10, Math.max(0, Math.round(pain))) : 0;

/** Trimmed, and null when nothing is left. */
const text = (value: string | null | undefined): string | null => value?.trim() || null;

export type InjuryInput = {
  region: InjuryRegion;
  /** Kept only on a region with two sides. */
  side: InjurySide | null;
  startedOn: string;
  pain: number;
  triggers?: string | null;
  notes?: string | null;
};

const fields = (input: InjuryInput) => ({
  region: input.region,
  side: hasSides(input.region) ? input.side : null,
  startedOn: input.startedOn,
  pain: clampPain(input.pain),
  triggers: text(input.triggers),
  notes: text(input.notes),
});

export const createInjury = (userId: string, input: InjuryInput): Injury => {
  const row = {
    id: randomId(),
    userId,
    ...fields(input),
    resolvedOn: null,
    resolution: null,
    adaptations: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  db.insert(injuries).values(row).run();
  return row;
};

/** An edit of what was recorded (the region, its side, when, the pain then, triggers, notes). */
export const updateInjury = (userId: string, id: string, input: InjuryInput): void => {
  db.update(injuries)
    .set({ ...fields(input), updatedAt: new Date() })
    .where(and(eq(injuries.id, id), eq(injuries.userId, userId)))
    .run();
};

export type UpdateInput = {
  date: string;
  trend: InjuryTrend;
  pain: number | null;
  note?: string | null;
};

/** A word on how the problem is going. Refused (null) for a problem not the owner's. */
export const addInjuryUpdate = (
  userId: string,
  injuryId: string,
  input: UpdateInput,
): InjuryUpdate | null => {
  if (!getInjury(userId, injuryId)) return null;
  const row = {
    id: randomId(),
    userId,
    injuryId,
    date: input.date,
    trend: input.trend,
    pain: input.pain == null ? null : clampPain(input.pain),
    note: text(input.note),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  db.insert(injuryUpdates).values(row).run();
  return row;
};

export const deleteInjuryUpdate = (userId: string, id: string): void => {
  db.delete(injuryUpdates)
    .where(and(eq(injuryUpdates.id, id), eq(injuryUpdates.userId, userId)))
    .run();
};

/** Resolved: the locks lift (owner's call, 2026-12-10), the history stays. */
export const resolveInjury = (
  userId: string,
  id: string,
  input: { resolvedOn: string; resolution: string | null },
): void => {
  db.update(injuries)
    .set({
      resolvedOn: input.resolvedOn,
      resolution: text(input.resolution),
      updatedAt: new Date(),
    })
    .where(and(eq(injuries.id, id), eq(injuries.userId, userId)))
    .run();
};

/** Back to active (resolved by mistake, or it came back): the locks return. */
export const reopenInjury = (userId: string, id: string): void => {
  db.update(injuries)
    .set({ resolvedOn: null, resolution: null, updatedAt: new Date() })
    .where(and(eq(injuries.id, id), eq(injuries.userId, userId)))
    .run();
};

/** The problem and its updates. Local only: no tombstone. */
export const deleteInjury = (userId: string, id: string): void => {
  db.transaction((tx) => {
    tx.delete(injuryUpdates)
      .where(and(eq(injuryUpdates.injuryId, id), eq(injuryUpdates.userId, userId)))
      .run();
    tx.delete(injuries)
      .where(and(eq(injuries.id, id), eq(injuries.userId, userId)))
      .run();
  });
};

/* ── The timeline's reads ──────────────────────────────────────────────── */

/** Problems that started or were resolved in the window (`from` on). */
export const timelineInjuriesQuery = (userId: string, from: string) =>
  db
    .select({
      id: injuries.id,
      region: injuries.region,
      side: injuries.side,
      startedOn: injuries.startedOn,
      pain: injuries.pain,
      resolvedOn: injuries.resolvedOn,
      resolution: injuries.resolution,
      createdAt: injuries.createdAt,
      updatedAt: injuries.updatedAt,
    })
    .from(injuries)
    .where(
      and(
        eq(injuries.userId, userId),
        or(gte(injuries.startedOn, from), gte(injuries.resolvedOn, from)),
      ),
    );

/** The window's updates, with the problem each belongs to. */
export const timelineInjuryUpdatesQuery = (userId: string, from: string) =>
  db
    .select({
      id: injuryUpdates.id,
      injuryId: injuryUpdates.injuryId,
      date: injuryUpdates.date,
      trend: injuryUpdates.trend,
      pain: injuryUpdates.pain,
      note: injuryUpdates.note,
      createdAt: injuryUpdates.createdAt,
      region: injuries.region,
      side: injuries.side,
    })
    .from(injuryUpdates)
    .innerJoin(injuries, eq(injuries.id, injuryUpdates.injuryId))
    .where(and(eq(injuryUpdates.userId, userId), gte(injuryUpdates.date, from)));

/** The first day a problem was recorded on, or null: the timeline pages back to it. */
export const firstInjuryDay = (userId: string): string | null =>
  db
    .select({ v: min(injuries.startedOn) })
    .from(injuries)
    .where(eq(injuries.userId, userId))
    .all()[0]?.v ?? null;
