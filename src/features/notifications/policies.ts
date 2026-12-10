import { diaryActivity } from '@/features/nutrition/day-marks.repo';
import { localDateKey } from '@/features/training/dates';
import { resolveLocale } from '@/i18n';
import { en } from '@/i18n/en';
import { es } from '@/i18n/es';
import { session, settings } from '@/lib/storage';

import {
  DIARY_EVENT_ID,
  DIARY_REMINDER_TITLE,
  diaryReadSpan,
  diaryReminders,
  diaryReminderUrl,
  staleDiaryNotes,
} from './diary-reminder';
import {
  NOTIFICATION_EVENTS,
  RETIRED_EVENT_IDS,
  type EventConfig,
  type NotificationEvent,
} from './events';
import { isDailyAtOneTime, monthDaysOf, scheduleEntries } from './schedule-entries';
import { tipForDate, upcomingTips } from './tips';
import {
  cancelNotifications,
  dismissNotifications,
  ensureNotificationPermission,
  hasNotificationPermission,
  presentedNotifications,
  scheduleDaily,
  scheduleMonthly,
  scheduleOnce,
  scheduleWeekly,
} from './service';

/**
 * Reconciles the OS schedule with the notification-event catalogue: for every
 * event, cancel what was scheduled before and reschedule from its current
 * config. Idempotent — call it whenever an input changes (boot, master switch,
 * any event edit).
 */

// resolveLocale, not settings.getLocale(): with no explicit choice the UI falls
// back to the device language, and notification copy must match it.
const strings = () => (resolveLocale() === 'es' ? es : en);

export const getEventConfig = (event: NotificationEvent): EventConfig =>
  settings.getEventConfig<EventConfig>(event.id, event.defaults);

/** The local day the last reconcile ran on: a foreground top-up waits for the next one. */
let reconciledOn = '';

/**
 * The evening diary reminder's own pass (`diary-reminder.ts`): cancel what it booked, take down
 * a reminder in the shade that no longer holds, and — while the master switch and the event are
 * on and a lifter exists — book the days that still lack something. Run by the reconcile and,
 * alone, after every write to the diary (`refreshDiaryReminder`).
 */
const reconcileDiary = async (event: NotificationEvent, prompt: boolean): Promise<void> => {
  await cancelNotifications(settings.getEventIds(event.id));
  settings.setEventIds(event.id, []);
  const userId = session.getUserId();
  const on = settings.getNotificationsEnabled() && getEventConfig(event).enabled;
  const now = new Date();
  const today = localDateKey(now);
  const span = diaryReadSpan(today);
  const activity = on && userId ? diaryActivity(userId, span.from, span.to) : null;
  await dismissNotifications(staleDiaryNotes(await presentedNotifications(), activity, today));
  if (!activity) return;
  const due = diaryReminders(activity, now);
  if (!due.length) return;
  const granted = await (prompt ? ensureNotificationPermission() : hasNotificationPermission());
  if (!granted) return;
  const dict = strings();
  const ids: string[] = [];
  try {
    for (const r of due) {
      ids.push(
        await scheduleOnce('diary-v1', r.at, {
          title: dict[DIARY_REMINDER_TITLE[r.missing]],
          body: dict[event.notifBodyKey],
          data: {
            event: event.id,
            date: r.date,
            missing: r.missing,
            url: diaryReminderUrl(r.date),
          },
        }),
      );
    }
  } finally {
    // Recorded as they land, as every booking is.
    settings.setEventIds(event.id, ids);
  }
};

/** `prompt`: whether a reconcile may ask for the OS permission (never on a foreground top-up). */
const reconcile = async (prompt: boolean): Promise<void> => {
  reconciledOn = localDateKey();
  const masterOn = settings.getNotificationsEnabled();
  const locale = resolveLocale();
  const dict = strings();

  // Events that no longer exist still own OS notifications from an older build.
  for (const retired of RETIRED_EVENT_IDS) {
    const stale = settings.getEventIds(retired);
    if (stale.length) await cancelNotifications(stale);
    // Clear the config too: the catalogue will never read it again.
    settings.clearEvent(retired);
  }

  for (const event of NOTIFICATION_EVENTS) {
    if (event.tuning === 'evening') {
      await reconcileDiary(event, prompt);
      continue;
    }
    await cancelNotifications(settings.getEventIds(event.id));
    settings.setEventIds(event.id, []);

    if (!masterOn) continue;
    const cfg = getEventConfig(event);
    if (!cfg.enabled) continue;
    // The daily tip draws its own days and a monthly event has its day of the
    // month; a weekly one needs real weekdays.
    const entries = scheduleEntries(cfg);
    if (event.tuning === 'weekly' && !entries.length) continue;

    const granted = await (prompt ? ensureNotificationPermission() : hasNotificationPermission());
    if (!granted) return; // no permission — nothing else can schedule either

    // One tip a day, each day at its own seeded moment, so a one-shot per day:
    // a repeating trigger would land at the same time every week. The moments
    // and the tips are the date's, so booking the run again changes nothing.
    if (event.tuning === 'daily-random') {
      // Recorded as they land: anything the OS already accepted must stay
      // cancellable even if a later call throws (expo caps pending
      // notifications) — an id we forget can never be unscheduled again.
      const tipIds: string[] = [];
      try {
        for (const { date, at } of upcomingTips(new Date())) {
          const tip = tipForDate(locale, date);
          tipIds.push(await scheduleOnce('reminders', at, { ...tip, data: { event: event.id } }));
        }
      } finally {
        settings.setEventIds(event.id, tipIds);
      }
      continue;
    }

    const content = {
      title: dict[event.notifTitleKey],
      body: dict[event.notifBodyKey],
      data: { event: event.id },
    };
    const ids: string[] = [];
    try {
      if (event.tuning === 'monthly') {
        // One repeating trigger per day of the month it lands on (up to four).
        for (const day of monthDaysOf(cfg)) {
          ids.push(await scheduleMonthly('reminders', day, cfg.hour, cfg.minute, content));
        }
      } else if (isDailyAtOneTime(entries)) {
        ids.push(await scheduleDaily('reminders', entries[0].hour, entries[0].minute, content));
      } else {
        for (const e of entries) {
          ids.push(await scheduleWeekly('reminders', e.weekday, e.hour, e.minute, content));
        }
      }
    } finally {
      settings.setEventIds(event.id, ids);
    }
  }
};

/**
 * One reconcile at a time. Every edit on the settings screen fires this, and two
 * overlapping runs interleave their cancel/schedule passes — the second cancels
 * ids the first has not recorded yet, orphaning a whole batch.
 */
let inFlight: Promise<void> = Promise.resolve();

const enqueue = (run: () => Promise<void>): Promise<void> => {
  inFlight = inFlight.then(run, run);
  return inFlight;
};

export const syncNotificationEvents = (): Promise<void> => enqueue(() => reconcile(true));

const DIARY_EVENT = NOTIFICATION_EVENTS.find((e) => e.id === DIARY_EVENT_ID);

/**
 * The evening reminder again after a write to the diary (`useDiaryReminder`): a day logged or
 * marked loses its reminder, and one in the shade goes. Never asks for the permission; in the
 * same queue as every reconcile.
 */
export const refreshDiaryReminder = (): Promise<void> => {
  const event = DIARY_EVENT;
  return event ? enqueue(() => reconcileDiary(event, false)) : Promise.resolve();
};

/**
 * Back in the foreground: the tips are one-shots booked `TIP_DAYS_AHEAD` days
 * ahead and a process can outlive the run, so the first return of each day books
 * it on — without asking for the permission, since nobody tapped anything.
 */
export const topUpNotificationEvents = (): Promise<void> =>
  localDateKey() === reconciledOn ? Promise.resolve() : enqueue(() => reconcile(false));
