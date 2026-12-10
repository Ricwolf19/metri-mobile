import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EventConfig } from './events';

const mocks = vi.hoisted(() => ({
  masterOn: true,
  configs: new Map<string, unknown>(),
  ids: new Map<string, string[]>(),
  cleared: [] as string[],
  cancelled: [] as string[],
  next: 0,
  weekly: [] as { weekday: number; hour: number; minute: number; title: string }[],
  daily: [] as { hour: number; minute: number; title: string }[],
  monthly: [] as { day: number; hour: number; minute: number; title: string }[],
  once: [] as { at: Date; title: string; event?: string; date?: string; kind?: string }[],
  /** The 1-based one-shot that throws (the OS refusing past its cap), or null. */
  failOnce: null as number | null,
  /** The 1-based monthly trigger that throws, or null. */
  failMonthly: null as number | null,
  /** How many times a reconcile asked the OS for the permission. */
  prompts: 0,
  /** The lifter the headless reconcile reads, null before onboarding. */
  userId: null as string | null,
  /** What the diary read returns (`diaryActivity`). */
  diary: {
    foodDays: [] as string[],
    waterDays: [] as string[],
    marks: new Map<string, { food?: 'unknown' | 'fasted'; water?: 'unknown' }>(),
    phaseStart: null as string | null,
  },
  presented: [] as { id: string; data: { event?: string; date?: string; missing?: string } }[],
  dismissed: [] as string[],
}));

vi.mock('@/i18n', () => ({ resolveLocale: () => 'en' }));
vi.mock('@/features/nutrition/day-marks.repo', () => ({
  diaryActivity: () => mocks.diary,
}));
vi.mock('@/lib/storage', () => ({
  session: { getUserId: () => mocks.userId },
  settings: {
    getNotificationsEnabled: () => mocks.masterOn,
    getEventConfig: (id: string, defaults: EventConfig) => ({
      ...defaults,
      ...(mocks.configs.get(id) as object),
    }),
    getEventIds: (id: string) => mocks.ids.get(id) ?? [],
    setEventIds: (id: string, ids: string[]) => mocks.ids.set(id, ids),
    clearEvent: (id: string) => {
      mocks.cleared.push(id);
      mocks.configs.delete(id);
      mocks.ids.delete(id);
    },
  },
}));
vi.mock('./service', () => ({
  cancelNotifications: async (ids: string[]) => {
    mocks.cancelled.push(...ids);
  },
  presentedNotifications: async () => mocks.presented,
  dismissNotifications: async (ids: string[]) => {
    mocks.dismissed.push(...ids);
  },
  ensureNotificationPermission: async () => {
    mocks.prompts += 1;
    return true;
  },
  hasNotificationPermission: async () => true,
  scheduleDaily: async (_kind: string, hour: number, minute: number, c: { title: string }) => {
    mocks.daily.push({ hour, minute, title: c.title });
    return `os-${++mocks.next}`;
  },
  scheduleWeekly: async (
    _kind: string,
    weekday: number,
    hour: number,
    minute: number,
    c: { title: string },
  ) => {
    mocks.weekly.push({ weekday, hour, minute, title: c.title });
    return `os-${++mocks.next}`;
  },
  scheduleMonthly: async (
    _kind: string,
    day: number,
    hour: number,
    minute: number,
    c: { title: string },
  ) => {
    if (mocks.monthly.length + 1 === mocks.failMonthly) throw new Error('too many pending');
    mocks.monthly.push({ day, hour, minute, title: c.title });
    return `os-${++mocks.next}`;
  },
  scheduleOnce: async (
    kind: string,
    at: Date,
    c: { title: string; data?: { event?: string; date?: string } },
  ) => {
    if (mocks.once.length + 1 === mocks.failOnce) throw new Error('too many pending');
    mocks.once.push({ at, title: c.title, event: c.data?.event, date: c.data?.date, kind });
    return `os-${++mocks.next}`;
  },
}));

const { en } = await import('@/i18n/en');
const { refreshDiaryReminder, syncNotificationEvents, topUpNotificationEvents } =
  await import('./policies');
const { TIP_DAYS_AHEAD, TIP_WINDOW, tipForDate } = await import('./tips');

const { NOTIFICATION_EVENTS } = await import('./events');

const WEIGH = en['notif.weighTitle'];
const MEASURE = en['notif.measureTitle'];

beforeEach(() => {
  mocks.masterOn = true;
  mocks.configs.clear();
  mocks.ids.clear();
  mocks.cleared = [];
  mocks.cancelled = [];
  mocks.next = 0;
  mocks.weekly = [];
  mocks.daily = [];
  mocks.monthly = [];
  mocks.once = [];
  mocks.failOnce = null;
  mocks.failMonthly = null;
  mocks.prompts = 0;
  mocks.userId = null;
  mocks.diary = { foodDays: [], waterDays: [], marks: new Map(), phaseStart: null };
  mocks.presented = [];
  mocks.dismissed = [];
  // Only the event under test speaks.
  mocks.configs.set('metri-tips', { enabled: false });
  mocks.configs.set('measurements', { enabled: false });
});

describe('retired events', () => {
  // The OS keeps firing what an older build scheduled until someone cancels it.
  it('cancels what the training time, the check-in and the calorie nudge left scheduled', async () => {
    mocks.ids.set('training-time', ['t1', 't2']);
    mocks.ids.set('session-checkin', ['c1', 'c-once']);
    mocks.ids.set('calories', ['k1']);
    mocks.configs.set('training-time', { enabled: true });

    await syncNotificationEvents();

    expect(mocks.cancelled).toEqual(expect.arrayContaining(['t1', 't2', 'c1', 'c-once', 'k1']));
    expect(mocks.cleared).toEqual(
      expect.arrayContaining(['daily-checkin', 'training-time', 'session-checkin', 'calories']),
    );
    expect(mocks.configs.has('training-time')).toBe(false);
  });
});

describe('weigh-in', () => {
  it('lands on each of its weekdays at its time', async () => {
    mocks.configs.set('weigh-in', { weekdays: [2, 5], hour: 7, minute: 30 });
    await syncNotificationEvents();
    expect(mocks.weekly).toEqual([
      { weekday: 2, hour: 7, minute: 30, title: WEIGH },
      { weekday: 5, hour: 7, minute: 30, title: WEIGH },
    ]);
    expect(mocks.ids.get('weigh-in')).toEqual(['os-1', 'os-2']);
  });

  it('collapses every day at one time into a single daily trigger', async () => {
    mocks.configs.set('weigh-in', { weekdays: [1, 2, 3, 4, 5, 6, 7], hour: 6, minute: 0 });
    await syncNotificationEvents();
    expect(mocks.weekly).toEqual([]);
    expect(mocks.daily).toEqual([{ hour: 6, minute: 0, title: WEIGH }]);
  });

  it('replaces what it scheduled before rather than adding to it', async () => {
    mocks.ids.set('weigh-in', ['old-1', 'old-2']);
    await syncNotificationEvents();
    expect(mocks.cancelled).toEqual(expect.arrayContaining(['old-1', 'old-2']));
    expect(mocks.ids.get('weigh-in')).not.toContain('old-1');
  });

  it('schedules nothing with the master switch off, and still cancels', async () => {
    mocks.masterOn = false;
    mocks.ids.set('weigh-in', ['old-1']);
    await syncNotificationEvents();
    expect(mocks.weekly).toEqual([]);
    expect(mocks.cancelled).toContain('old-1');
    expect(mocks.ids.get('weigh-in')).toEqual([]);
  });
});

describe('weigh-in default', () => {
  // Three weigh-ins a week is what the weekly average needs to be judged.
  it('lands Monday, Wednesday and Friday at 07:30 until the lifter picks', async () => {
    await syncNotificationEvents();
    expect(mocks.weekly).toEqual([
      { weekday: 2, hour: 7, minute: 30, title: WEIGH },
      { weekday: 4, hour: 7, minute: 30, title: WEIGH },
      { weekday: 6, hour: 7, minute: 30, title: WEIGH },
    ]);
  });
});

describe('body measurements', () => {
  beforeEach(() => {
    mocks.configs.set('measurements', {});
    mocks.configs.set('weigh-in', { enabled: false });
  });

  it('is on by default, once a month on the 1st at 07:30', async () => {
    expect(NOTIFICATION_EVENTS.find((e) => e.id === 'measurements')?.defaults).toMatchObject({
      enabled: true,
      monthDay: 1,
      hour: 7,
      minute: 30,
    });
    await syncNotificationEvents();
    expect(mocks.monthly).toEqual([{ day: 1, hour: 7, minute: 30, title: MEASURE }]);
    expect(mocks.weekly).toEqual([]);
    expect(mocks.ids.get('measurements')).toEqual(['os-1']);
  });

  it('lands on the day and time picked, clamped to a day every month has', async () => {
    mocks.configs.set('measurements', { monthDay: 31, hour: 20, minute: 15 });
    await syncNotificationEvents();
    expect(mocks.monthly).toEqual([{ day: 28, hour: 20, minute: 15, title: MEASURE }]);
  });

  it('lands up to four times a month, one trigger per day', async () => {
    mocks.configs.set('measurements', { monthDay: 1, timesPerMonth: 4, hour: 7, minute: 30 });
    await syncNotificationEvents();
    expect(mocks.monthly.map((m) => m.day)).toEqual([1, 8, 15, 22]);
    expect(mocks.ids.get('measurements')).toHaveLength(4);
  });

  // A config saved before the count existed reads as once; its single trigger must go.
  it('replaces the one trigger an earlier build left with one per day', async () => {
    mocks.ids.set('measurements', ['old-m']);
    mocks.configs.set('measurements', { monthDay: 5, timesPerMonth: 2 });
    await syncNotificationEvents();
    expect(mocks.cancelled).toContain('old-m');
    expect(mocks.monthly.map((m) => m.day)).toEqual([5, 19]);
    expect(mocks.ids.get('measurements')).toEqual(['os-1', 'os-2']);
  });

  it('keeps the triggers the OS took when a later one is refused', async () => {
    mocks.configs.set('measurements', { timesPerMonth: 4 });
    mocks.failMonthly = 3;
    await expect(syncNotificationEvents()).rejects.toThrow('too many pending');
    expect(mocks.ids.get('measurements')).toEqual(['os-1', 'os-2']);
  });

  it('schedules nothing when switched off, and cancels what it had', async () => {
    mocks.configs.set('measurements', { enabled: false });
    mocks.ids.set('measurements', ['old-m']);
    await syncNotificationEvents();
    expect(mocks.monthly).toEqual([]);
    expect(mocks.cancelled).toContain('old-m');
  });
});

describe('daily tip', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 06:00: today's moment is still ahead, wherever the window put it.
    vi.setSystemTime(new Date(2026, 11, 1, 6, 0));
    mocks.configs.set('metri-tips', { enabled: true });
    mocks.configs.set('weigh-in', { enabled: false });
    mocks.configs.set('diary-evening', { enabled: false });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('books one tip a day, each inside the daytime window, today first', async () => {
    await syncNotificationEvents();
    expect(mocks.once).toHaveLength(TIP_DAYS_AHEAD);
    expect(mocks.weekly).toEqual([]);
    const dates = mocks.once.map(({ at }) => at.getDate());
    expect(dates).toEqual(Array.from({ length: TIP_DAYS_AHEAD }, (_, i) => 1 + i));
    for (const { at } of mocks.once) {
      const minute = at.getHours() * 60 + at.getMinutes();
      expect(minute).toBeGreaterThanOrEqual(TIP_WINDOW.from);
      expect(minute).toBeLessThan(TIP_WINDOW.to);
    }
    expect(mocks.once[0]).toMatchObject({
      title: tipForDate('en', '2026-12-01').title,
      event: 'metri-tips',
    });
    expect(mocks.ids.get('metri-tips')).toHaveLength(TIP_DAYS_AHEAD);
  });

  // Every edit and every boot reconciles: the days must land where they were.
  it('books the same moments again on a re-run, replacing the first run', async () => {
    await syncNotificationEvents();
    const first = mocks.once.map(({ at }) => at.getTime());
    const firstIds = mocks.ids.get('metri-tips')!;
    mocks.once = [];
    await syncNotificationEvents();
    expect(mocks.once.map(({ at }) => at.getTime())).toEqual(first);
    expect(mocks.cancelled).toEqual(expect.arrayContaining(firstIds));
  });

  // The run is booked from launch: a process that outlived it stopped the tips
  // for good, while the lifter kept opening the app.
  it('books the run on at the first return of a new day, without asking again', async () => {
    await syncNotificationEvents();
    expect(mocks.prompts).toBe(1);
    mocks.once = [];

    await topUpNotificationEvents();
    expect(mocks.once).toEqual([]);

    vi.setSystemTime(new Date(2026, 11, 2, 6, 0));
    await topUpNotificationEvents();
    expect(mocks.once).toHaveLength(TIP_DAYS_AHEAD);
    expect(mocks.once[TIP_DAYS_AHEAD - 1].at.getDate()).toBe(15);
    expect(mocks.prompts).toBe(1);

    mocks.once = [];
    await topUpNotificationEvents();
    expect(mocks.once).toEqual([]);
  });

  it('keeps the ids the OS took when a later one is refused', async () => {
    mocks.failOnce = 4;
    await expect(syncNotificationEvents()).rejects.toThrow('too many pending');
    expect(mocks.ids.get('metri-tips')).toEqual(['os-1', 'os-2', 'os-3']);
  });
});

// Owner's call, 2026-12-10: at 20:00, only on a day whose food or water is still unlogged.
describe('the evening diary reminder', () => {
  const FOOD_AND_WATER = en['notif.diaryBothTitle'];
  const WATER = en['notif.diaryWaterTitle'];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 10, 9, 0));
    mocks.configs.set('weigh-in', { enabled: false });
    mocks.userId = 'u-1';
    // Keeps both: food and water logged yesterday.
    mocks.diary = {
      foodDays: ['2026-12-09'],
      waterDays: ['2026-12-09'],
      marks: new Map(),
      phaseStart: null,
    };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('books 20:00 on each of the next seven days that lacks something, on its own channel', async () => {
    await syncNotificationEvents();
    expect(mocks.once.map((o) => o.date)).toEqual([
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
    ]);
    expect(mocks.once[0]).toMatchObject({
      title: FOOD_AND_WATER,
      event: 'diary-evening',
      kind: 'diary-v1',
    });
    expect(mocks.once[0].at).toEqual(new Date(2026, 11, 10, 20, 0));
    expect(mocks.ids.get('diary-evening')).toHaveLength(7);
  });

  it('names only what is missing, and books nothing for a day logged or marked', async () => {
    mocks.diary.foodDays.push('2026-12-10');
    mocks.diary.marks.set('2026-12-11', { food: 'fasted', water: 'unknown' });
    await syncNotificationEvents();
    expect(mocks.once[0]).toMatchObject({ date: '2026-12-10', title: WATER });
    expect(mocks.once.map((o) => o.date)).not.toContain('2026-12-11');
  });

  it("never asks about a kind the lifter doesn't keep, nor a lifter who keeps neither", async () => {
    mocks.diary.waterDays = [];
    await syncNotificationEvents();
    expect(mocks.once[0].title).toBe(en['notif.diaryFoodTitle']);

    mocks.once = [];
    mocks.diary.foodDays = [];
    await syncNotificationEvents();
    expect(mocks.once).toEqual([]);
  });

  it('books today no more once 20:00 has passed', async () => {
    vi.setSystemTime(new Date(2026, 11, 10, 20, 30));
    await syncNotificationEvents();
    expect(mocks.once[0].date).toBe('2026-12-11');
  });

  // A write to the diary books it again: the reminder goes the moment the day is logged.
  it('cancels what it booked when the day is logged, and takes down the one in the shade', async () => {
    await syncNotificationEvents();
    const booked = mocks.ids.get('diary-evening')!;
    mocks.presented = [
      { id: 'shown-today', data: { event: 'diary-evening', date: '2026-12-10', missing: 'both' } },
      { id: 'shown-before', data: { event: 'diary-evening', date: '2026-12-09', missing: 'food' } },
      { id: 'a-tip', data: { event: 'metri-tips' } },
    ];
    mocks.once = [];
    mocks.diary.foodDays.push('2026-12-10');
    mocks.diary.marks.set('2026-12-10', { water: 'unknown' });

    await refreshDiaryReminder();

    expect(mocks.cancelled).toEqual(expect.arrayContaining(booked));
    expect(mocks.once.map((o) => o.date)).not.toContain('2026-12-10');
    expect(mocks.dismissed.sort()).toEqual(['shown-before', 'shown-today']);
    // Never asks for the permission: nobody tapped anything.
    expect(mocks.prompts).toBe(1);
  });

  it('keeps one in the shade while what it names is still missing', async () => {
    mocks.presented = [
      { id: 'water', data: { event: 'diary-evening', date: '2026-12-10', missing: 'water' } },
    ];
    mocks.diary.foodDays.push('2026-12-10');
    await refreshDiaryReminder();
    expect(mocks.dismissed).toEqual([]);
  });

  it('books nothing and takes every one down when switched off', async () => {
    mocks.configs.set('diary-evening', { enabled: false });
    mocks.presented = [
      { id: 'shown', data: { event: 'diary-evening', date: '2026-12-10', missing: 'both' } },
    ];
    await syncNotificationEvents();
    expect(mocks.once).toEqual([]);
    expect(mocks.dismissed).toEqual(['shown']);
  });
});
