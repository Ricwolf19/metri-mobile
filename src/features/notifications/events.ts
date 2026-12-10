import type { TranslationKey } from '@/i18n/en';

import { DIARY_REMINDER_HOUR } from './diary-reminder';

/**
 * The fixed catalogue of app-scheduled notification events. Feature-owned: the
 * user tunes each one, and shipping a new feature adds its event HERE — the
 * settings screen picks it up and sections it by `group`.
 */
type NotificationEventId = 'metri-tips' | 'weigh-in' | 'measurements' | 'diary-evening';

/**
 * Ids that shipped in an earlier build and no longer exist. Their OS
 * notifications outlive the catalogue entry, so the reconciler still has to
 * cancel them — otherwise a retired reminder fires forever.
 *
 * Owner's call, 2026-12-01: the training-time reminder and the session check-in
 * went (the calendar marks the days itself, so asking was inconsistent), and the
 * calorie nudge moved to Home's rotating cards. Its id stays retired: the evening
 * diary reminder (2026-12-10) is a new event, `diary-evening`.
 */
export const RETIRED_EVENT_IDS = [
  'daily-checkin',
  'training-time',
  'session-checkin',
  'calories',
] as const;

/**
 * What the settings card offers beyond on/off:
 * - `weekly`       — the weekdays it fires on, and one time of day.
 * - `daily-random` — nothing: once a day, at a moment of the daytime window
 *   (`TIP_WINDOW`) that changes from day to day.
 * - `monthly`      — how many times a month (1–4), the day of the month of the
 *   first (1–28, a day every month has; the rest spread evenly after it), and one
 *   time of day.
 * - `evening`      — nothing: at 20:00, and only on a day whose food or water is
 *   still unlogged (`diary-reminder.ts`).
 */
type EventTuning = 'weekly' | 'daily-random' | 'monthly' | 'evening';

/** Section of the settings screen: what the notification is about. */
export type EventGroup = 'body' | 'nutrition' | 'learning';

export type EventConfig = {
  enabled: boolean;
  /** `weekly` events: the time of day. */
  hour: number;
  minute: number;
  /** `weekly` events: the days it fires, expo-numbered (1 = Sun … 7 = Sat); all 7 = daily.
   * The lifter's own pick, never moved by anything else. */
  weekdays: number[];
  /** `monthly` events: the starting day of the spread (1–28, `monthDayOf`). */
  monthDay: number;
  /** `monthly` events: how many times a month, 1–4 (`timesPerMonthOf`), spread from `monthDay`. */
  timesPerMonth: number;
};

export type NotificationEvent = {
  id: NotificationEventId;
  group: EventGroup;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  notifTitleKey: TranslationKey;
  notifBodyKey: TranslationKey;
  tuning: EventTuning;
  defaults: EventConfig;
};

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

export const NOTIFICATION_EVENTS: NotificationEvent[] = [
  {
    id: 'metri-tips',
    group: 'learning',
    titleKey: 'notifEvent.tipsTitle',
    descKey: 'notifEvent.tipsDesc',
    // Copy comes from the rotating pool in `tips.ts`, not from these keys;
    // they stay as the fallback the scheduler never normally reaches.
    notifTitleKey: 'notifEvent.tipsTitle',
    notifBodyKey: 'notifEvent.tipsDesc',
    tuning: 'daily-random',
    // The time fields are not read: each day draws its own moment (`tipMinuteFor`).
    defaults: {
      enabled: true,
      hour: 9,
      minute: 0,
      weekdays: ALL_DAYS,
      monthDay: 1,
      timesPerMonth: 1,
    },
  },
  {
    id: 'weigh-in',
    group: 'body',
    titleKey: 'notifEvent.weighTitle',
    descKey: 'notifEvent.weighDesc',
    notifTitleKey: 'notif.weighTitle',
    notifBodyKey: 'notif.weighBody',
    tuning: 'weekly',
    // Three mornings a week, first thing — the same conditions each time, and the
    // three weigh-ins a week the weekly average needs to be judged (owner's call, 2026-12-01).
    defaults: {
      enabled: true,
      hour: 7,
      minute: 30,
      weekdays: [2, 4, 6],
      monthDay: 1,
      timesPerMonth: 1,
    },
  },
  {
    id: 'measurements',
    group: 'body',
    titleKey: 'notifEvent.measureTitle',
    descKey: 'notifEvent.measureDesc',
    notifTitleKey: 'notif.measureTitle',
    notifBodyKey: 'notif.measureBody',
    tuning: 'monthly',
    // The tape changes too slowly to read between weigh-ins: once a month by default, up to
    // four times (owner's call, 2026-12-01). The first of the month, at the weigh-in's hour.
    defaults: { enabled: true, hour: 7, minute: 30, weekdays: [], monthDay: 1, timesPerMonth: 1 },
  },
  {
    id: 'diary-evening',
    group: 'nutrition',
    titleKey: 'notifEvent.diaryTitle',
    descKey: 'notifEvent.diaryDesc',
    // The title names what is missing (`DIARY_REMINDER_TITLE`); this one is the fallback.
    notifTitleKey: 'notif.diaryBothTitle',
    notifBodyKey: 'notif.diaryBody',
    tuning: 'evening',
    // Owner's call, 2026-12-10: on by default, an opt-out. The time fields are not read: it lands
    // at `DIARY_REMINDER_HOUR`, and only on a day that still lacks something.
    defaults: {
      enabled: true,
      hour: DIARY_REMINDER_HOUR,
      minute: 0,
      weekdays: ALL_DAYS,
      monthDay: 1,
      timesPerMonth: 1,
    },
  },
];

/** Render order of the settings sections, each a heading with a hint under it. */
export const EVENT_GROUPS: {
  group: EventGroup;
  labelKey: TranslationKey;
  hintKey: TranslationKey;
}[] = [
  { group: 'body', labelKey: 'notifGroup.body', hintKey: 'notifGroup.bodyHint' },
  { group: 'nutrition', labelKey: 'notifGroup.nutrition', hintKey: 'notifGroup.nutritionHint' },
  { group: 'learning', labelKey: 'notifGroup.learning', hintKey: 'notifGroup.learningHint' },
];
