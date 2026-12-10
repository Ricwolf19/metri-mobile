import type { DayMarkKind, DayMarkStatus } from '@/db/schema';
import { addDays } from '@/features/body/weekly';
import { dateFromKey, localDateKey } from '@/features/training/dates';

/**
 * Unknown days (owner's call, 2026-12-10: a missing number beats a wrong 0 that skews the
 * metrics). A day's FOOD and, apart, its WATER read as one of a few states, worked out from what
 * was logged and the lifter's own marks (`day_marks`), pure so every reader agrees:
 *
 * - logged: something was logged and the day is not marked unknown. Counted.
 * - fasted (food only): marked fasted with nothing logged, a real day of 0 kcal. Counted.
 * - unknown: marked unknown — eaten or drunk but not (fully) recorded. Its entries stay, the
 *   day leaves every metric until the mark is cleared.
 * - unlogged: a PAST day with nothing logged and no mark. Unknown by itself: no row is written.
 * - open: today with nothing logged and no mark yet. The day is not over: never counted, never
 *   called unknown.
 * - ahead: after today. Planned, not eaten (`copy-days.ts`): never counted, whatever it holds.
 *
 * A metric counts only logged and fasted days and says how many of its days are unknown
 * (`isUnknownDay`). Logging a food clears a fasted mark (the writers do it, `clearFasted`); a
 * fasted mark still found beside food (a file, an older write) reads as logged. An unknown mark
 * stays until the lifter clears it, whatever is logged after it.
 */

/** A day's marks, by kind. Water has no fast. */
export type DayMarks = { food?: DayMarkStatus; water?: 'unknown' };

/** The marks of a span, by day ('YYYY-MM-DD'). */
export type MarksByDate = ReadonlyMap<string, DayMarks>;

export const NO_MARKS: MarksByDate = new Map();

/**
 * Stored rows as a lookup by day. Stored text: a kind or a status this build does not know, and a
 * water `fasted`, read as no mark.
 */
export const marksByDate = (
  rows: readonly { date: string; kind: string; status: string }[],
): Map<string, DayMarks> => {
  const out = new Map<string, DayMarks>();
  for (const r of rows) {
    const marks: DayMarks = { ...out.get(r.date) };
    if (r.kind === 'food' && (r.status === 'unknown' || r.status === 'fasted')) {
      marks.food = r.status;
    } else if (r.kind === 'water' && r.status === 'unknown') marks.water = 'unknown';
    else continue;
    out.set(r.date, marks);
  }
  return out;
};

/** Whether `status` is a mark `kind` can carry: unknown for both, fasted for food alone. */
export const canMark = (kind: DayMarkKind, status: DayMarkStatus): boolean =>
  status === 'unknown' || kind === 'food';

export type FoodDayState = 'logged' | 'fasted' | 'unknown' | 'unlogged' | 'open' | 'ahead';
export type WaterDayState = Exclude<FoodDayState, 'fasted'>;

/** What a day's food reads as (the module's head). `entries` is how many were logged that day. */
export const foodDayState = (day: {
  date: string;
  today: string;
  entries: number;
  mark?: DayMarkStatus;
}): FoodDayState => {
  if (day.date > day.today) return 'ahead';
  if (day.mark === 'unknown') return 'unknown';
  if (day.entries > 0) return 'logged';
  if (day.mark === 'fasted') return 'fasted';
  return day.date < day.today ? 'unlogged' : 'open';
};

/** What a day's water reads as: the food's states, without a fast. */
export const waterDayState = (day: {
  date: string;
  today: string;
  drinks: number;
  mark?: 'unknown';
}): WaterDayState => {
  if (day.date > day.today) return 'ahead';
  if (day.mark === 'unknown') return 'unknown';
  if (day.drinks > 0) return 'logged';
  return day.date < day.today ? 'unlogged' : 'open';
};

/** Counted by a metric: food logged, or a fasted day's real 0. */
export const countsFood = (state: FoodDayState): boolean =>
  state === 'logged' || state === 'fasted';

/** Unknown to a metric — left out of it, and said: marked unknown, or a past day with nothing. */
export const isUnknownDay = (state: FoodDayState | WaterDayState): boolean =>
  state === 'unknown' || state === 'unlogged';

/** The days food counts on: the days something was logged, less those marked unknown, plus the
 * fasted ones. What the streak reads. */
export const countedFoodDays = (logged: Iterable<string>, marks: MarksByDate): Set<string> => {
  const out = new Set<string>();
  for (const date of logged) if (marks.get(date)?.food !== 'unknown') out.add(date);
  for (const [date, m] of marks) if (m.food === 'fasted') out.add(date);
  return out;
};

/**
 * A lifter KEEPS a kind once they logged or marked it in this many days (owner's call,
 * 2026-12-01: someone who never logs food is never nagged about it): only a kept kind is asked
 * about, on Home and by the evening reminder.
 */
export const DIARY_RECENT_DAYS = 14;

/** From this hour today joins the days to fill: earlier, "nothing logged" is the day under way. */
export const EVENING_HOUR = 18;

/** How far back Home's card looks: the last seven days, today included once evening comes. */
const FILL_WINDOW_DAYS = 7;

/** What the lifter logged and marked over a span — the read the card and the reminder share. */
export type DiaryActivity = {
  /** Each day with a food entry (repeats are fine). */
  foodDays: readonly string[];
  /** Each day with a drink. */
  waterDays: readonly string[];
  marks: MarksByDate;
  /** The running phase's first day, null with none: every food target comes from it. */
  phaseStart: string | null;
};

const earliest = (days: Iterable<string>, from: string, to: string): string | null => {
  let first: string | null = null;
  for (const d of days) if (d >= from && d <= to && (first == null || d < first)) first = d;
  return first;
};

const markedDays = (marks: MarksByDate, kind: DayMarkKind): string[] =>
  [...marks].filter(([, m]) => m[kind] != null).map(([date]) => date);

/**
 * The first day each kind is asked about, or null while the lifter does not keep it: the
 * earliest day of the last `DIARY_RECENT_DAYS` that holds an entry or a mark of that kind — so a
 * lifter who just began is never asked about the days before — and, for food, a running phase
 * from its start (within that span).
 */
export const followedSince = (
  a: DiaryActivity,
  today: string,
): { food: string | null; water: string | null } => {
  const from = addDays(today, -DIARY_RECENT_DAYS);
  const food = earliest([...a.foodDays, ...markedDays(a.marks, 'food')], from, today);
  const phase = a.phaseStart == null ? null : a.phaseStart > from ? a.phaseStart : from;
  return {
    food: food != null && phase != null ? (food < phase ? food : phase) : (food ?? phase),
    water: earliest([...a.waterDays, ...markedDays(a.marks, 'water')], from, today),
  };
};

/** The states a day still wants something in. */
type Wanted = 'unknown' | 'unlogged' | 'open';

/** A day that still wants something: the state of each kind that does, null for one that is fine
 * or not kept. */
export type DayToFill = {
  date: string;
  food: Wanted | null;
  water: Wanted | null;
};

const wanted = (state: FoodDayState | WaterDayState | null): Wanted | null =>
  state === 'unknown' || state === 'unlogged' || state === 'open' ? state : null;

/**
 * Home's "to fill" card: the last `FILL_WINDOW_DAYS` days (today only from `EVENING_HOUR`) whose
 * food or water, kept and asked about since `followedSince`, is unlogged, marked unknown, or —
 * today — not logged yet. Newest first. A day ahead is never listed.
 */
export const daysToFill = (a: DiaryActivity, today: string, hour: number): DayToFill[] => {
  const since = followedSince(a, today);
  const food = new Set(a.foodDays);
  const water = new Set(a.waterDays);
  const out: DayToFill[] = [];
  for (let back = 0; back < FILL_WINDOW_DAYS; back += 1) {
    const date = addDays(today, -back);
    if (back === 0 && hour < EVENING_HOUR) continue;
    const marks = a.marks.get(date);
    const f =
      since.food != null && date >= since.food
        ? foodDayState({ date, today, entries: food.has(date) ? 1 : 0, mark: marks?.food })
        : null;
    const w =
      since.water != null && date >= since.water
        ? waterDayState({ date, today, drinks: water.has(date) ? 1 : 0, mark: marks?.water })
        : null;
    const day: DayToFill = { date, food: wanted(f), water: wanted(w) };
    if (day.food || day.water) out.push(day);
  }
  return out;
};

/**
 * What `date` still lacks for the evening reminder: each kept kind with NO entry and NO mark (a
 * mark settles a day, whatever it says). `date` may be ahead of `today`: a day copied ahead
 * already holds its food.
 */
export const missingOn = (
  a: DiaryActivity,
  date: string,
  today: string,
): { food: boolean; water: boolean } => {
  const since = followedSince(a, today);
  const marks = a.marks.get(date);
  return {
    food: since.food != null && date >= since.food && !a.foodDays.includes(date) && !marks?.food,
    water:
      since.water != null && date >= since.water && !a.waterDays.includes(date) && !marks?.water,
  };
};

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The day a link into Nutrition asks for (Home's "to fill" card, the evening reminder): a real
 * calendar day no later than today, or null — a missing, malformed ("2026-02-31") or future one
 * leaves the tab on the day it shows.
 */
export const askedDay = (param: unknown, today: string): string | null => {
  if (typeof param !== 'string' || !DAY_KEY.test(param)) return null;
  if (localDateKey(dateFromKey(param)) !== param) return null;
  return param <= today ? param : null;
};
