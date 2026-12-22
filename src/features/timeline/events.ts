import type {
  BodyGoal,
  BodyPhase,
  DayMarkKind,
  DayMarkStatus,
  InjuryRegion,
  InjurySide,
  InjuryTrend,
  Meal,
  ProgressMediaKind,
  ProgressPose,
  UserProgramStatus,
} from '@/db/schema';
import { MEASUREMENT_SITES, type SiteId } from '@/features/body/sites';
import { addDays, MIN_WEIGH_INS, weekIndexOf } from '@/features/body/weekly';
import { MEALS, mealOf } from '@/features/nutrition/diary';
import { POSES } from '@/features/photos/checkins';
import { localDateKey } from '@/features/training/dates';
import { isFreeSession } from '@/features/training/free-session';
import type { ExerciseRecord } from '@/features/training/records';
import { recordedDurationSeconds } from '@/features/training/session-end';

/**
 * The timeline's event model: everything metri records, as one list of dated
 * events, newest first. Pure — the screen hands it what the repos read
 * (`timeline.repo.ts`, `useTimeline.ts`) and draws what comes back, so the
 * grouping, the order and every delta are tested here without a database.
 * Nothing is stored: a correction anywhere re-reads into the same list.
 */

/** What the chips narrow the list to. */
export type TimelineFilter = 'all' | 'training' | 'records' | 'body' | 'nutrition' | 'photos';

export const TIMELINE_FILTERS: readonly TimelineFilter[] = [
  'all',
  'training',
  'records',
  'body',
  'nutrition',
  'photos',
];

/** A record one exercise set in a session (`records.ts`), with the exercise's display name. */
export type SessionRecordLine = { exerciseId: string; name: string; record: ExerciseRecord };

type Dated = {
  /** Unique across the list: the FlashList key. */
  key: string;
  /** The local day it belongs to, 'YYYY-MM-DD'. */
  date: string;
  /** Epoch ms that orders events of one kind within their day, newest first. */
  at: number;
};

export type SessionEvent = Dated & {
  kind: 'session';
  logId: string;
  /** The split's stored name and order (`dayDisplayName`); null once the split is gone. */
  dayName: string | null;
  dayOrder: number | null;
  /** A free session (`free-session.ts`): tied to no program, it is named as one. */
  free: boolean;
  durationSeconds: number;
  setCount: number;
  /** Unrounded: the row rounds once, in the display unit. */
  volumeKg: number;
  /** The records the session set, in the order the exercises were trained. */
  records: SessionRecordLine[];
};

export type WeighInEvent = Dated & {
  kind: 'weighIn';
  weightKg: number;
  /** The 7-day average ending that day (`weekly.ts`: one reading is water, the week is the signal). */
  avgKg: number;
  /** Weigh-ins in that average: under `MIN_WEIGH_INS` it is shown, never judged. */
  avgCount: number;
  /** Against the 7 days before, only when both weeks hold enough weigh-ins to judge. */
  weekChangeKg: number | null;
};

type TapeSite = {
  site: SiteId;
  valueCm: number;
  /** Against the site's previous reading, whenever it was; null for its first. */
  deltaCm: number | null;
};

export type TapeEvent = Dated & { kind: 'tape'; sites: TapeSite[] };

type CheckinThumb = {
  id: string;
  kind: ProgressMediaKind;
  thumbUri: string;
  durationMs: number | null;
};

export type CheckinEvent = Dated & {
  kind: 'checkin';
  checkinId: string;
  photos: number;
  clips: number;
  /** The first few items, photos in pose order then clips: drawn only while the photos are unlocked. */
  thumbs: CheckinThumb[];
};

export type FoodEvent = Dated & {
  kind: 'food';
  kcal: number;
  /** The phase's calorie target on that day, adjustments made later taken back; null with no phase. */
  targetKcal: number | null;
  /** Meals holding an entry, in `MEALS` order, with their calories. */
  meals: { meal: Meal; kcal: number }[];
  entries: number;
  /** The day's food mark (`nutrition/day-marks.ts`): a day marked unknown is never read against
   * the target; a fast is a day of 0 with no entries (beside food it reads as logged). */
  mark: DayMarkStatus | null;
};

export type PhaseEvent = Dated & {
  kind: 'phase';
  goalId: string;
  phase: BodyPhase;
  edge: 'start' | 'end';
  /** Still running: its calendar can be opened. */
  active: boolean;
  /** Signed, as stored (negative = losing). */
  rateKgPerWeek: number;
  durationWeeks: number;
  /** `end` only: the phase week it ended in (week 1 is its first seven days). */
  endedWeek: number | null;
};

export type ProgramEvent = Dated & {
  kind: 'program';
  userProgramId: string;
  /** The template enrolled from: its page, while it exists. */
  programId: string;
  /** The template's stored name; null once it was deleted. */
  name: string | null;
  edge: 'start' | 'finish';
};

/** A problem recorded, an update on how it goes, or its resolution (owner's call, 2026-12-10). */
export type InjuryEvent = Dated & {
  kind: 'injury';
  injuryId: string;
  region: InjuryRegion;
  side: InjurySide | null;
  edge: 'start' | 'update' | 'resolved';
  /** The pain then (a start), the pain said with an update; null when none was. */
  pain: number | null;
  /** An update's better / same / worse. */
  trend: InjuryTrend | null;
  /** How a resolved problem was handled, as written. */
  resolution: string | null;
};

export type TimelineEvent =
  | SessionEvent
  | WeighInEvent
  | TapeEvent
  | CheckinEvent
  | FoodEvent
  | PhaseEvent
  | ProgramEvent
  | InjuryEvent;

/** What the repos read for one window, in plain shapes. */
export type TimelineSources = {
  /** The window's first day, inclusive: nothing earlier becomes an event. */
  from: string;
  /** Today: a day ahead (a copied meal plan) is planned, not history. */
  today: string;
  sessions: readonly {
    id: string;
    startedAt: Date;
    completedAt: Date | null;
    durationSeconds: number | null;
    /** The session's enrollment; a free session carries `FREE_SESSION_ID`. */
    userProgramId?: string;
    dayName: string | null;
    dayOrder: number | null;
    setCount: number;
    volumeKg: number;
  }[];
  /** logId → the records that session set (`sessionRecordsFor`). */
  records: ReadonlyMap<string, readonly SessionRecordLine[]>;
  /** Any order; reaching 13 days before `from` so the window's first averages are whole. */
  weighIns: readonly { date: string; weightKg: number | null }[];
  /** The window's tape readings, any order. */
  tape: readonly { date: string; site: string; valueCm: number }[];
  /** Each site's newest reading before `from`: what the window's first readings change from. */
  tapeBefore: readonly { site: string; valueCm: number }[];
  checkins: readonly { id: string; date: string; createdAt: Date }[];
  media: readonly {
    id: string;
    checkinId: string | null;
    kind: ProgressMediaKind;
    pose: ProgressPose | null;
    thumbUri: string;
    durationMs: number | null;
    takenAt: Date;
  }[];
  /** The diary summed per day and meal. */
  food: readonly { date: string; meal: string; kcal: number; entries: number }[];
  /** The lifter's day marks (`marksBetweenQuery`); absent reads as none. */
  marks?: readonly { date: string; kind: DayMarkKind; status: DayMarkStatus }[];
  goals: readonly Pick<
    BodyGoal,
    | 'id'
    | 'phase'
    | 'startDate'
    | 'endedAt'
    | 'createdAt'
    | 'targetKcal'
    | 'adjustments'
    | 'rateKgPerWeek'
    | 'durationWeeks'
  >[];
  programs: readonly {
    id: string;
    programId: string;
    name: string | null;
    status: UserProgramStatus;
    startedAt: Date | null;
    completedAt: Date | null;
  }[];
  /** Problems that started or were resolved in the window. */
  injuries: readonly {
    id: string;
    region: InjuryRegion;
    side: InjurySide | null;
    startedOn: string;
    pain: number;
    resolvedOn: string | null;
    resolution: string | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
  /** The window's updates, each with its problem's region and side. */
  injuryUpdates: readonly {
    id: string;
    injuryId: string;
    region: InjuryRegion;
    side: InjurySide | null;
    date: string;
    trend: InjuryTrend;
    pain: number | null;
    createdAt: Date;
  }[];
};

/** How many of a check-in's items its row may draw. */
const CHECKIN_THUMBS = 4;

const WEEK_DAYS = 7;

const round = (n: number, decimals: number): number => {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
};

const SITE_ORDER = new Map<string, number>(MEASUREMENT_SITES.map((s, i) => [s.id, i]));
const isSite = (site: string): site is SiteId => SITE_ORDER.has(site);

/** Within one day, top to bottom: milestones, then the work, then the readings, then the diary. */
const rankOf = (e: TimelineEvent): number => {
  switch (e.kind) {
    case 'program':
      return e.edge === 'finish' ? 0 : 1;
    case 'phase':
      // A phase started the day the last one ended reads above its end: newest first.
      return e.edge === 'start' ? 2 : 3;
    case 'session':
      return 4;
    case 'checkin':
      return 5;
    case 'weighIn':
      return 6;
    case 'tape':
      return 7;
    case 'food':
      return 8;
    case 'injury':
      // Beside the work it bears on: after the session, before the readings.
      return e.edge === 'resolved' ? 4.5 : e.edge === 'start' ? 4.6 : 4.7;
  }
};

/** Newest day first; within a day by `rankOf`, then newest first. */
const compareEvents = (a: TimelineEvent, b: TimelineEvent): number =>
  b.date.localeCompare(a.date) ||
  rankOf(a) - rankOf(b) ||
  b.at - a.at ||
  a.key.localeCompare(b.key);

const average = (values: readonly number[]): number =>
  round(values.reduce((sum, v) => sum + v, 0) / values.length, 2);

const sessionEvents = (s: TimelineSources): SessionEvent[] =>
  s.sessions.map((log) => {
    const end = log.completedAt ?? log.startedAt;
    return {
      kind: 'session',
      key: `session:${log.id}`,
      // A session is filed on the day it ended (`sessionFiling`).
      date: localDateKey(end),
      at: end.getTime(),
      logId: log.id,
      dayName: log.dayName,
      dayOrder: log.dayOrder,
      free: isFreeSession(log),
      durationSeconds: recordedDurationSeconds(log, end.getTime()),
      setCount: log.setCount,
      volumeKg: log.volumeKg,
      records: [...(s.records.get(log.id) ?? [])],
    };
  });

/**
 * One event per weigh-in day: the reading, the 7-day average ending that day,
 * and that average against the 7 days before — the change only when both weeks
 * hold `MIN_WEIGH_INS`, since a thinner week is shown but never judged.
 */
const weighInEvents = (s: TimelineSources): WeighInEvent[] => {
  const readings = s.weighIns
    .filter((w): w is { date: string; weightKg: number } => w.weightKg != null)
    .sort((a, b) => a.date.localeCompare(b.date));
  // One reading a day at most, so a fortnight back is a short walk from `i`.
  const between = (i: number, first: string, last: string) => {
    const out: number[] = [];
    for (let j = i; j >= 0 && readings[j].date >= first; j--) {
      if (readings[j].date <= last) out.push(readings[j].weightKg);
    }
    return out;
  };
  return readings.flatMap((w, i): WeighInEvent[] => {
    if (w.date < s.from) return [];
    const week = between(i, addDays(w.date, -(WEEK_DAYS - 1)), w.date);
    const before = between(i, addDays(w.date, -(2 * WEEK_DAYS - 1)), addDays(w.date, -WEEK_DAYS));
    const avgKg = average(week);
    const judged = week.length >= MIN_WEIGH_INS && before.length >= MIN_WEIGH_INS;
    return [
      {
        kind: 'weighIn',
        key: `weighIn:${w.date}`,
        date: w.date,
        at: 0,
        weightKg: w.weightKg,
        avgKg,
        avgCount: week.length,
        weekChangeKg: judged ? round(avgKg - average(before), 2) : null,
      },
    ];
  });
};

/** One event per tape day, each site against its previous reading (catalogue order; an unknown site is skipped). */
const tapeEvents = (s: TimelineSources): TapeEvent[] => {
  const last = new Map<string, number>(s.tapeBefore.map((r) => [r.site, r.valueCm]));
  const byDay = new Map<string, TapeSite[]>();
  const rows = [...s.tape].sort((a, b) => a.date.localeCompare(b.date));
  for (const row of rows) {
    if (!isSite(row.site)) continue;
    const previous = last.get(row.site);
    last.set(row.site, row.valueCm);
    if (row.date < s.from) continue;
    const day = byDay.get(row.date) ?? [];
    day.push({
      site: row.site,
      valueCm: row.valueCm,
      deltaCm: previous == null ? null : round(row.valueCm - previous, 1),
    });
    byDay.set(row.date, day);
  }
  return [...byDay].map(([date, sites]) => ({
    kind: 'tape',
    key: `tape:${date}`,
    date,
    at: 0,
    sites: sites.sort((a, b) => SITE_ORDER.get(a.site)! - SITE_ORDER.get(b.site)!),
  }));
};

const poseRank = (pose: ProgressPose | null): number => (pose ? POSES.indexOf(pose) : POSES.length);

const checkinEvents = (s: TimelineSources): CheckinEvent[] =>
  s.checkins
    .filter((c) => c.date >= s.from)
    .map((c) => {
      const items = s.media.filter((m) => m.checkinId === c.id);
      const photos = items
        .filter((m) => m.kind === 'photo')
        .sort(
          (a, b) =>
            poseRank(a.pose) - poseRank(b.pose) || a.takenAt.getTime() - b.takenAt.getTime(),
        );
      const clips = items
        .filter((m) => m.kind === 'video')
        .sort((a, b) => a.takenAt.getTime() - b.takenAt.getTime());
      return {
        kind: 'checkin',
        key: `checkin:${c.id}`,
        date: c.date,
        at: c.createdAt.getTime(),
        checkinId: c.id,
        photos: photos.length,
        clips: clips.length,
        thumbs: [...photos, ...clips]
          .slice(0, CHECKIN_THUMBS)
          .map(({ id, kind, thumbUri, durationMs }) => ({ id, kind, thumbUri, durationMs })),
      };
    });

/**
 * The phase running on `date` (started by then, not ended before it, the
 * newest start winning — `photos/stats.ts` `phaseOn`'s rule) and its calorie
 * target that day: the target now, less every adjustment made after the day.
 * A refresh of the targets keeps no history, so a day before one reads the
 * refreshed number.
 */
export const targetKcalOn = (goals: TimelineSources['goals'], date: string): number | null => {
  let found: TimelineSources['goals'][number] | null = null;
  for (const goal of goals) {
    if (goal.startDate > date) continue;
    if (goal.endedAt && localDateKey(goal.endedAt) < date) continue;
    if (!found || goal.startDate > found.startDate) found = goal;
  }
  if (!found) return null;
  const later = (found.adjustments ?? []).filter((a) => a.date > date);
  return found.targetKcal - later.reduce((sum, a) => sum + a.kcalDelta, 0);
};

const foodEvents = (s: TimelineSources): FoodEvent[] => {
  const byDay = new Map<string, Map<Meal, { kcal: number; entries: number }>>();
  for (const row of s.food) {
    if (row.date < s.from || row.date > s.today || row.entries <= 0) continue;
    const day = byDay.get(row.date) ?? new Map<Meal, { kcal: number; entries: number }>();
    // Stored text: a meal this build does not know reads as Other (`mealOf`).
    const meal = mealOf(row.meal);
    const sum = day.get(meal) ?? { kcal: 0, entries: 0 };
    day.set(meal, { kcal: sum.kcal + row.kcal, entries: sum.entries + row.entries });
    byDay.set(row.date, day);
  }
  const marks = new Map<string, DayMarkStatus>();
  for (const m of s.marks ?? []) {
    if (m.kind === 'food' && m.date >= s.from && m.date <= s.today) marks.set(m.date, m.status);
  }
  // A fast is a day recorded too: one of 0, with nothing in it.
  for (const [date, status] of marks) {
    if (status === 'fasted' && !byDay.has(date)) byDay.set(date, new Map());
  }
  return [...byDay].map(([date, day]) => {
    const meals = MEALS.flatMap((meal) => {
      const sum = day.get(meal);
      return sum ? [{ meal, kcal: sum.kcal }] : [];
    });
    const entries = [...day.values()].reduce((total, m) => total + m.entries, 0);
    const marked = marks.get(date) ?? null;
    // Beside food a fast is no fast (`foodDayState`): the day reads as logged.
    const mark = marked === 'fasted' && entries > 0 ? null : marked;
    return {
      kind: 'food',
      key: `food:${date}`,
      date,
      at: 0,
      kcal: meals.reduce((total, m) => total + m.kcal, 0),
      // An unknown day is never judged (owner's call, 2026-12-10).
      targetKcal: mark === 'unknown' ? null : targetKcalOn(s.goals, date),
      meals,
      entries,
      mark,
    };
  });
};

const phaseEvents = (s: TimelineSources): PhaseEvent[] =>
  s.goals.flatMap((goal) => {
    const base = {
      kind: 'phase' as const,
      goalId: goal.id,
      phase: goal.phase,
      active: goal.endedAt == null,
      rateKgPerWeek: goal.rateKgPerWeek,
      durationWeeks: goal.durationWeeks,
    };
    const out: PhaseEvent[] = [];
    if (goal.startDate >= s.from) {
      out.push({
        ...base,
        key: `phase:${goal.id}:start`,
        date: goal.startDate,
        at: goal.createdAt.getTime(),
        edge: 'start',
        endedWeek: null,
      });
    }
    if (goal.endedAt) {
      const date = localDateKey(goal.endedAt);
      if (date >= s.from) {
        out.push({
          ...base,
          key: `phase:${goal.id}:end`,
          date,
          at: goal.endedAt.getTime(),
          edge: 'end',
          endedWeek: Math.max(1, weekIndexOf(date, goal.startDate) + 1),
        });
      }
    }
    return out;
  });

const programEvents = (s: TimelineSources): ProgramEvent[] =>
  s.programs.flatMap((p) => {
    const base = {
      kind: 'program' as const,
      userProgramId: p.id,
      programId: p.programId,
      name: p.name,
    };
    const out: ProgramEvent[] = [];
    if (p.startedAt && localDateKey(p.startedAt) >= s.from) {
      out.push({
        ...base,
        key: `program:${p.id}:start`,
        date: localDateKey(p.startedAt),
        at: p.startedAt.getTime(),
        edge: 'start',
      });
    }
    if (p.status === 'completed' && p.completedAt && localDateKey(p.completedAt) >= s.from) {
      out.push({
        ...base,
        key: `program:${p.id}:finish`,
        date: localDateKey(p.completedAt),
        at: p.completedAt.getTime(),
        edge: 'finish',
      });
    }
    return out;
  });

const injuryEvents = (s: TimelineSources): InjuryEvent[] => [
  ...s.injuries.flatMap((p) => {
    const base = {
      kind: 'injury' as const,
      injuryId: p.id,
      region: p.region,
      side: p.side,
      trend: null,
    };
    const out: InjuryEvent[] = [];
    if (p.startedOn >= s.from) {
      out.push({
        ...base,
        key: `injury:${p.id}:start`,
        date: p.startedOn,
        at: p.createdAt.getTime(),
        edge: 'start',
        pain: p.pain,
        resolution: null,
      });
    }
    if (p.resolvedOn && p.resolvedOn >= s.from) {
      out.push({
        ...base,
        key: `injury:${p.id}:resolved`,
        date: p.resolvedOn,
        at: p.updatedAt.getTime(),
        edge: 'resolved',
        pain: null,
        resolution: p.resolution,
      });
    }
    return out;
  }),
  ...s.injuryUpdates.map((u) => ({
    kind: 'injury' as const,
    key: `injury-update:${u.id}`,
    date: u.date,
    at: u.createdAt.getTime(),
    injuryId: u.injuryId,
    region: u.region,
    side: u.side,
    edge: 'update' as const,
    pain: u.pain,
    trend: u.trend,
    resolution: null,
  })),
];

/** Every event of the window, newest first (`compareEvents`). Nothing after today. */
export const buildTimeline = (s: TimelineSources): TimelineEvent[] =>
  [
    ...sessionEvents(s),
    ...weighInEvents(s),
    ...tapeEvents(s),
    ...checkinEvents(s),
    ...foodEvents(s),
    ...phaseEvents(s),
    ...programEvents(s),
    ...injuryEvents(s),
  ]
    .filter((e) => e.date >= s.from && e.date <= s.today)
    .sort(compareEvents);

/**
 * Whether a chip keeps an event. A phase is the body's and the diary's: it sets
 * both; a problem is the training's and the body's.
 */
export const matchesFilter = (event: TimelineEvent, filter: TimelineFilter): boolean => {
  switch (filter) {
    case 'all':
      return true;
    case 'training':
      return event.kind === 'session' || event.kind === 'program' || event.kind === 'injury';
    case 'records':
      return event.kind === 'session' && event.records.length > 0;
    case 'body':
      return (
        event.kind === 'weighIn' ||
        event.kind === 'tape' ||
        event.kind === 'phase' ||
        event.kind === 'injury'
      );
    case 'nutrition':
      return event.kind === 'food' || event.kind === 'phase';
    case 'photos':
      return event.kind === 'checkin';
  }
};

/** One row of the virtualized list: a month heading, a day heading, or an event of that day. */
export type TimelineItem =
  | { type: 'month'; key: string; month: string }
  | { type: 'day'; key: string; date: string }
  | { type: 'event'; key: string; event: TimelineEvent; lastOfDay: boolean };

/**
 * The list the screen draws: the events a chip keeps (already newest first),
 * under a heading per day and a separator per month ('YYYY-MM').
 */
export const timelineItems = (
  events: readonly TimelineEvent[],
  filter: TimelineFilter,
): TimelineItem[] => {
  const shown = events.filter((e) => matchesFilter(e, filter));
  const items: TimelineItem[] = [];
  let month = '';
  let day = '';
  shown.forEach((event, i) => {
    const eventMonth = event.date.slice(0, 7);
    if (eventMonth !== month) {
      month = eventMonth;
      items.push({ type: 'month', key: `month:${month}`, month });
    }
    if (event.date !== day) {
      day = event.date;
      items.push({ type: 'day', key: `day:${day}`, date: day });
    }
    items.push({
      type: 'event',
      key: event.key,
      event,
      lastOfDay: shown[i + 1]?.date !== event.date,
    });
  });
  return items;
};
