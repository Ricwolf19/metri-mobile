import { dateFromKey } from '@/features/training/dates';
import { WEEKDAY_KEY, weekdayLetter } from '@/features/training/labels';
import type { TFunction } from '@/i18n';

import type { DayReport } from '../reports';

/** A day as a report names it: under its bar ("M 30") and when it is read ("Monday · 30 Nov"). */
export type DayLabel = { short: string; long: string };

/** The week's days as the charts label them. `dayMonth` is the lifter's date preset. */
export const dayLabels = (
  dates: readonly string[],
  { t, locale, dayMonth }: { t: TFunction; locale: string; dayMonth: (d: Date) => string },
): DayLabel[] =>
  dates.map((date) => {
    const d = dateFromKey(date);
    // Expo-numbered weekdays (1 = Sunday), as every weekday in the app.
    const weekday = d.getDay() + 1;
    return {
      short: `${weekdayLetter(locale, weekday)} ${d.getDate()}`,
      long: `${t(WEEKDAY_KEY[weekday])} · ${dayMonth(d)}`,
    };
  });

/**
 * What a day's bar says when it is read, when the day is not plainly logged: a fast (a real 0),
 * a day marked unknown, or one with nothing logged — why it draws no bar. Null for a logged day,
 * which its card captions itself.
 */
export const dayStateCaption = (d: DayReport, long: string, t: TFunction): string | null =>
  d.state === 'fasted'
    ? t('reports.fasted', { day: long })
    : d.state === 'unknown'
      ? t('reports.markedUnknown', { day: long })
      : d.logged
        ? null
        : t('reports.notLogged', { day: long });

/** The bar read at rest: today while it is in the week, else the last day logged, else Sunday. */
export const restingDay = (days: readonly DayReport[], today: string): number => {
  const todayAt = days.findIndex((d) => d.date === today);
  if (todayAt >= 0) return todayAt;
  const lastLogged = days.map((d) => d.logged).lastIndexOf(true);
  return lastLogged >= 0 ? lastLogged : days.length - 1;
};
