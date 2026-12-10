import { and, eq, gte, inArray, lte } from 'drizzle-orm';

import { db } from '@/db/client';
import { dayMarks, foodLogs, waterLogs, type DayMarkKind, type DayMarkStatus } from '@/db/schema';
import { activeGoalQuery } from '@/features/body/body-goals.repo';
import { randomId } from '@/lib/crypto';

import { canMark, marksByDate, type DiaryActivity } from './day-marks';
import { loggedDaysQuery } from './streak.repo';

type Writer = Pick<typeof db, 'delete'>;

/**
 * Mark `date`'s food or water (`day-marks.ts`): one mark per (user, day, kind), the newest
 * winning. A fast is the food's alone and only on a day with no food logged — the screen offers
 * it only then; a write that asks for one anyway is refused (false). LOCAL ONLY: no tombstone.
 */
export const setDayMark = (
  userId: string,
  date: string,
  kind: DayMarkKind,
  status: DayMarkStatus,
): boolean => {
  if (!canMark(kind, status)) return false;
  if (status === 'fasted') {
    const eaten = db
      .select({ id: foodLogs.id })
      .from(foodLogs)
      .where(and(eq(foodLogs.userId, userId), eq(foodLogs.date, date)))
      .limit(1)
      .all();
    if (eaten.length) return false;
  }
  const now = new Date();
  db.insert(dayMarks)
    .values({ id: randomId(), userId, date, kind, status, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [dayMarks.userId, dayMarks.date, dayMarks.kind],
      set: { status, updatedAt: now },
    })
    .run();
  return true;
};

/** Clear a day's mark of one kind: the day reads as what was logged again. */
export const clearDayMark = (userId: string, date: string, kind: DayMarkKind): void => {
  db.delete(dayMarks)
    .where(and(eq(dayMarks.userId, userId), eq(dayMarks.date, date), eq(dayMarks.kind, kind)))
    .run();
};

/**
 * Logging a food on a FASTED day clears the fast (owner's call, 2026-12-10): every writer of
 * `food_logs` calls this with the days it wrote, inside its own transaction. An unknown mark
 * stays.
 */
export const clearFasted = (tx: Writer, userId: string, dates: readonly string[]): void => {
  const days = [...new Set(dates)];
  if (!days.length) return;
  tx.delete(dayMarks)
    .where(
      and(
        eq(dayMarks.userId, userId),
        eq(dayMarks.kind, 'food'),
        eq(dayMarks.status, 'fasted'),
        inArray(dayMarks.date, days),
      ),
    )
    .run();
};

/** Live query: one day's marks (at most one per kind). */
export const dayMarksQuery = (userId: string, date: string) =>
  db
    .select({ date: dayMarks.date, kind: dayMarks.kind, status: dayMarks.status })
    .from(dayMarks)
    .where(and(eq(dayMarks.userId, userId), eq(dayMarks.date, date)));

/** Live query: the marks of a span of days ('YYYY-MM-DD', both ends in). */
export const marksBetweenQuery = (userId: string, from: string, to: string) =>
  db
    .select({ date: dayMarks.date, kind: dayMarks.kind, status: dayMarks.status })
    .from(dayMarks)
    .where(and(eq(dayMarks.userId, userId), gte(dayMarks.date, from), lte(dayMarks.date, to)));

/** Live query: each day a drink was logged between `from` and `to` (both in), once. */
export const waterDaysQuery = (userId: string, from: string, to: string) =>
  db
    .selectDistinct({ date: waterLogs.date })
    .from(waterLogs)
    .where(and(eq(waterLogs.userId, userId), gte(waterLogs.date, from), lte(waterLogs.date, to)));

/** The diary's activity over a span, read once (the evening reminder's, headless). */
export const diaryActivity = (userId: string, from: string, to: string): DiaryActivity => {
  const [goal] = activeGoalQuery(userId).all();
  return {
    foodDays: loggedDaysQuery(userId, from, to)
      .all()
      .map((d) => d.date),
    waterDays: waterDaysQuery(userId, from, to)
      .all()
      .map((d) => d.date),
    marks: marksByDate(marksBetweenQuery(userId, from, to).all()),
    phaseStart: goal?.startDate ?? null,
  };
};

/** The tables a write to which may change what `diaryActivity` reads. */
export const DIARY_TABLES: readonly string[] = [
  'food_logs',
  'water_logs',
  'day_marks',
  // A phase started or ended changes whether food is kept.
  'body_goals',
];
