import { addDays } from '@/features/body/weekly';
import { DIARY_RECENT_DAYS, missingOn, type DiaryActivity } from '@/features/nutrition/day-marks';
import { dateFromKey, localDateKey } from '@/features/training/dates';
import type { TranslationKey } from '@/i18n/en';

/**
 * The evening reminder (owner's call, 2026-12-10): at `DIARY_REMINDER_HOUR` on a day whose food
 * or water is still unlogged — no entry and no mark, for a kind the lifter keeps (`missingOn`) —
 * one notification says which. Pure: the reconcile (`policies.ts`) reads the diary and books
 * what this returns, one one-shot per day `DIARY_DAYS_AHEAD` ahead, and books them again on
 * every write to the diary, so a day logged or marked loses its reminder at once.
 */

export const DIARY_EVENT_ID = 'diary-evening';

/** 20:00: late enough that the day's meals are in, early enough to log them. */
export const DIARY_REMINDER_HOUR = 20;

/** One-shots booked ahead, today first: a lifter who stops opening metri stops being asked. */
const DIARY_DAYS_AHEAD = 7;

export type DiaryMissing = 'food' | 'water' | 'both';

export type DiaryReminder = { date: string; at: Date; missing: DiaryMissing };

const missingOf = (m: { food: boolean; water: boolean }): DiaryMissing | null =>
  m.food && m.water ? 'both' : m.food ? 'food' : m.water ? 'water' : null;

/** What `date` still lacks, as the reminder names it, or null when nothing. */
const diaryMissing = (a: DiaryActivity, date: string, today: string): DiaryMissing | null =>
  missingOf(missingOn(a, date, today));

/**
 * The reminders to book from `now`: each of the next `DIARY_DAYS_AHEAD` days (today first) whose
 * 20:00 is still ahead and which lacks something. A day copied ahead already holds its food, so
 * only its water is asked about.
 */
export const diaryReminders = (a: DiaryActivity, now: Date): DiaryReminder[] => {
  const today = localDateKey(now);
  const out: DiaryReminder[] = [];
  for (let ahead = 0; ahead < DIARY_DAYS_AHEAD; ahead += 1) {
    const date = addDays(today, ahead);
    const at = dateFromKey(date);
    at.setHours(DIARY_REMINDER_HOUR, 0, 0, 0);
    if (at <= now) continue;
    const missing = diaryMissing(a, date, today);
    if (missing) out.push({ date, at, missing });
  }
  return out;
};

export const DIARY_REMINDER_TITLE: Record<DiaryMissing, TranslationKey> = {
  both: 'notif.diaryBothTitle',
  food: 'notif.diaryFoodTitle',
  water: 'notif.diaryWaterTitle',
};

/** A tap opens Nutrition on the reminder's day (`askedDay` reads it). */
export const diaryReminderUrl = (date: string): string => `metri://nutrition?date=${date}`;

/**
 * The reminders in the shade to take down: one of an earlier day, or of today once nothing it
 * names is missing (logged or marked) — and every one while `a` is null (the event or the master
 * switch off). The app-icon dot goes with them.
 */
export const staleDiaryNotes = (
  presented: readonly { id: string; data: { event?: string; date?: string; missing?: string } }[],
  a: DiaryActivity | null,
  today: string,
): string[] =>
  presented
    .filter(({ data }) => {
      if (data.event !== DIARY_EVENT_ID) return false;
      if (!a || data.date !== today) return true;
      const now = missingOn(a, today, today);
      if (data.missing === 'food') return !now.food;
      if (data.missing === 'water') return !now.water;
      return !now.food && !now.water;
    })
    .map(({ id }) => id);

/** The span the reconcile reads: the days that tell what is kept, through the last day booked. */
export const diaryReadSpan = (today: string): { from: string; to: string } => ({
  from: addDays(today, -DIARY_RECENT_DAYS),
  to: addDays(today, DIARY_DAYS_AHEAD - 1),
});
