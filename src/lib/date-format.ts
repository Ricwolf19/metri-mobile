/** Display-only date formatting by the user's preset (docs/ui.md "Numbers, dates, units"). Storage keys stay 'YYYY-MM-DD'. */
export type DateFormat = 'system' | 'dmy' | 'mdy' | 'ymd' | 'dmmmy' | 'full';

export const DATE_FORMATS: readonly DateFormat[] = ['system', 'dmy', 'mdy', 'ymd', 'dmmmy', 'full'];

type LocaleTag = 'en' | 'es';

const TAG: Record<LocaleTag, string> = { en: 'en-US', es: 'es-MX' };

const pad2 = (n: number) => String(n).padStart(2, '0');

export const formatDate = (date: Date, format: DateFormat, locale: LocaleTag): string => {
  const d = pad2(date.getDate());
  const m = pad2(date.getMonth() + 1);
  const y = date.getFullYear();
  switch (format) {
    case 'dmy':
      return `${d}/${m}/${y}`;
    case 'mdy':
      return `${m}/${d}/${y}`;
    case 'ymd':
      return `${y}-${m}-${d}`;
    case 'dmmmy':
      return date.toLocaleDateString(TAG[locale], {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    case 'full':
      return date.toLocaleDateString(TAG[locale], {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    case 'system':
      return date.toLocaleDateString(TAG[locale]);
  }
};

/** A 'YYYY-MM-DD' storage key as the device-local day it names. */
const dayOfKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Same, for a 'YYYY-MM-DD' storage key (device-local). */
export const formatDateKey = (key: string, format: DateFormat, locale: LocaleTag): string =>
  formatDate(dayOfKey(key), format, locale);

/**
 * A day as a heading writes it, LONGEST FIRST, each naming the day beyond doubt: the preset's
 * own form, then shorter ones for a line too narrow for it (`FitText`): 'full' steps down to the
 * short weekday and month ("Wed, Nov 26, 2026", "mié, 26 nov 2026"), then to the day and month
 * alone ("Nov 26, 2026"). The year stays in every form, and the month stays a word where the
 * preset wrote one. A numeric preset is short already: its one form.
 */
export const formatDateKeyForms = (
  key: string,
  format: DateFormat,
  locale: LocaleTag,
): string[] => {
  const date = dayOfKey(key);
  const forms = [formatDate(date, format, locale)];
  if (format === 'full') {
    forms.push(
      date.toLocaleDateString(TAG[locale], {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      formatDate(date, 'dmmmy', locale),
    );
  }
  return [...new Set(forms)];
};

/** A month's name in the app's language ("Nov" / "November"): no preset prints months as words
 * differently, so this one ignores it. */
export const formatMonth = (
  date: Date,
  locale: LocaleTag,
  style: 'short' | 'long' = 'short',
): string => date.toLocaleDateString(TAG[locale], { month: style });

/** A month with its year, worded by the language ("November 2026", "noviembre de 2026"): a month
 * name glued to a year read wrong in Spanish. A heading, so the preset does not apply. */
export const formatMonthYear = (date: Date, locale: LocaleTag): string =>
  date.toLocaleDateString(TAG[locale], { month: 'long', year: 'numeric' });

/** Short day + month for compact charts and labels (respects the preset's day/month order). */
export const formatDayMonth = (date: Date, format: DateFormat, locale: LocaleTag): string => {
  if (format === 'mdy') return `${pad2(date.getMonth() + 1)}/${pad2(date.getDate())}`;
  if (format === 'dmy' || format === 'ymd')
    return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;
  return date.toLocaleDateString(TAG[locale], { day: 'numeric', month: 'short' });
};
