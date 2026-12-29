import { addDays } from '@/features/body/weekly';
import { dateFromKey } from '@/features/training/dates';

/**
 * The days a copy may go to, pure: a month at a time, Monday first, from a year back (a diary
 * filled in late) to a month ahead (a week of meals planned: copying ahead is planning, owner).
 */

const DAYS_BACK = 365;
const DAYS_AHEAD = 31;

/** The first and last day a copy may land on, around `today`. */
export const copyBounds = (today: string): { from: string; to: string } => ({
  from: addDays(today, -DAYS_BACK),
  to: addDays(today, DAYS_AHEAD),
});

/** What a copy starts on: the day after the one copied from, when it may land there. */
export const defaultCopyDays = (source: string, today: string): string[] => {
  const next = addDays(source, 1);
  const { from, to } = copyBounds(today);
  return from <= next && next <= to ? [next] : [];
};

/** 'YYYY-MM' of a day. */
export const monthOf = (day: string): string => day.slice(0, 7);

/** The month `by` months from `month` ('YYYY-MM'). */
export const shiftMonth = (month: string, by: number): string => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** A month's days, Monday first, as rows of seven: null where a row runs outside the month. */
export const monthGrid = (month: string): (string | null)[][] => {
  const first = `${month}-01`;
  const lead = (dateFromKey(first).getDay() + 6) % 7;
  const days: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = first; monthOf(day) === month; day = addDays(day, 1)) days.push(day);
  while (days.length % 7) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
};

/** A day picked or unpicked; the picks stay in calendar order. */
export const toggleDay = (days: readonly string[], day: string): string[] =>
  days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort();
