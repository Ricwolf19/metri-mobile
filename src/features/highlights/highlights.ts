import type {
  BodyGoal,
  BodyPhase,
  DayMarkStatus,
  ProgressMediaKind,
  ProgressPose,
  TrainingDayStatus,
} from '@/db/schema';
import { addDays, daysBetween, MIN_WEIGH_INS } from '@/features/body/weekly';
import { MEASUREMENT_SITES, type SiteId } from '@/features/body/sites';
import { countsFood, foodDayState, isUnknownDay } from '@/features/nutrition/day-marks';
import { dateFromKey, localDateKey, mondayOf } from '@/features/training/dates';
import {
  anomalyEnd,
  effortAnomalies,
  type EffortAnomaly,
} from '@/features/training/effort-anomalies';
import type { ExerciseRecord } from '@/features/training/records';
import {
  bestStrength,
  comparable,
  NORMAL_VARIATION,
  trendEstimate,
  type RatedSession,
} from '@/features/training/strength';

/**
 * Highlights: a month or a year of metri on one page, Wrapped-style (owner's
 * request, 2026-12-21). PURE and portable — plain rows in, plain numbers out,
 * no React, no SQLite, no words — so metrifitness.com can build the same page
 * from the same rows. Every block is null without the data it needs (the
 * screen hides it), and every judgement reuses a rule the app already holds:
 * records are `records.ts`'s, a lift's change the trends' comparable-sets
 * read, weight the WEEKLY AVERAGE (three weigh-ins or it is not judged), the
 * phase decides which way is good, the diary's unknown days stay out of every
 * average, and the effort check is `effort-anomalies.ts`.
 * @see src/features/highlights/AGENTS.md
 */

export type PeriodKind = 'month' | 'year';
/** `key` is 'YYYY-MM' for a month, 'YYYY' for a year: wire format of the route's param. */
export type Period = { kind: PeriodKind; key: string };

const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;
const YEAR_KEY = /^\d{4}$/;

/** A route param as a period, or null for anything malformed. */
export const parsePeriod = (raw: unknown): Period | null => {
  if (typeof raw !== 'string') return null;
  if (MONTH_KEY.test(raw)) return { kind: 'month', key: raw };
  if (YEAR_KEY.test(raw)) return { kind: 'year', key: raw };
  return null;
};

/** The period's days: `from` inclusive, `to` exclusive, both 'YYYY-MM-DD'. */
export const periodRange = (p: Period): { from: string; to: string } => {
  if (p.kind === 'year') return { from: `${p.key}-01-01`, to: `${Number(p.key) + 1}-01-01` };
  const [y, m] = p.key.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { from: `${p.key}-01`, to: `${next}-01` };
};

/** Whether the period is over by `today`: a closed one reads final, an open one "so far". */
export const isClosed = (p: Period, today: string): boolean => periodRange(p).to <= today;

const monthOf = (date: string): string => date.slice(0, 7);

/**
 * Every period from the first one holding `first` to the one holding `today`,
 * newest first — the picker's options. None before anything was recorded.
 */
export const periodsBetween = (first: string | null, today: string, kind: PeriodKind): Period[] => {
  if (!first || first > today) return [];
  const out: Period[] = [];
  if (kind === 'year') {
    for (let y = Number(today.slice(0, 4)); y >= Number(first.slice(0, 4)); y--)
      out.push({ kind, key: String(y) });
    return out;
  }
  let key = monthOf(today);
  const last = monthOf(first);
  while (key >= last) {
    out.push({ kind, key });
    const [y, m] = key.split('-').map(Number);
    key = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  }
  return out;
};

/**
 * The period the page opens on: the month just closed when something was
 * recorded in it or before (a recap reads best finished), else this month so far.
 */
export const defaultPeriod = (first: string | null, today: string): Period => {
  const thisMonth = monthOf(today);
  const [y, m] = thisMonth.split('-').map(Number);
  const previous = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  return first && monthOf(first) <= previous
    ? { kind: 'month', key: previous }
    : { kind: 'month', key: thisMonth };
};

/* ── Sources ─────────────────────────────────────────────────────────────── */

type Goal = Pick<
  BodyGoal,
  'phase' | 'startDate' | 'endedAt' | 'targetKcal' | 'proteinG' | 'adjustments' | 'rateKgPerWeek'
>;

/** What the repo reads for one period, in plain shapes (`highlights.repo.ts`). */
export type HighlightSources = {
  period: Period;
  today: string;
  /** Completed sessions that ENDED in the period, with their working-set totals. */
  sessions: readonly {
    id: string;
    completedAt: Date | null;
    durationSeconds: number | null;
    dayName: string | null;
    setCount: number;
    volumeKg: number;
  }[];
  /** logId → the records it set, read against each exercise's whole history. */
  records: ReadonlyMap<
    string,
    readonly { exerciseId: string; name: string; record: ExerciseRecord }[]
  >;
  /** The period's sessions per exercise, rated, oldest first. */
  byExercise: ReadonlyMap<string, readonly RatedSession[]>;
  loadless: (exerciseId: string) => boolean;
  /** The beginner presets send every set to failure on purpose: never an effort finding. */
  failureByDesign: boolean;
  trainingDays: readonly { date: string; status: TrainingDayStatus }[];
  weighIns: readonly { date: string; weightKg: number | null }[];
  tape: readonly { date: string; site: string; valueCm: number }[];
  goals: readonly Goal[];
  checkins: readonly { id: string; date: string }[];
  media: readonly {
    id: string;
    checkinId: string | null;
    kind: ProgressMediaKind;
    pose: ProgressPose | null;
    thumbUri: string;
    durationMs: number | null;
    takenAt: Date;
  }[];
  /** The diary summed per day. */
  food: readonly { date: string; kcal: number; proteinG: number; entries: number }[];
  marks: readonly { date: string; kind: string; status: string }[];
};

/* ── The model ───────────────────────────────────────────────────────────── */

type TrainingTotals = {
  sessions: number;
  sets: number;
  volumeKg: number;
  /** Summed recorded durations; null when none was recorded. */
  seconds: number | null;
  /** Distinct days with a finished session. */
  days: number;
};

type BestMonth = { month: string; sessions: number; volumeKg: number };
type BestSession = {
  logId: string;
  date: string;
  dayName: string | null;
  volumeKg: number;
  sets: number;
};

type Consistency = {
  /** Weeks (Monday first) with at least one session, and the longest run of them. */
  weeksTrained: number;
  longestWeekRun: number;
  /** Planned days trained against those trained or missed, once enough were marked. */
  adherence: { trained: number; missed: number; share: number } | null;
};

type RecordLine = { exerciseId: string; name: string; record: ExerciseRecord; date: string };
export type LiftChange = {
  exerciseId: string;
  firstKg: number;
  lastKg: number;
  /** last / first − 1 (0.08 = +8 %). */
  change: number;
  sessions: number;
};

type WeightVerdict = 'onTrack' | 'otherWay' | 'flat';
type WeightTrend = {
  /** The first and last weekly averages of the period, and the days between them. */
  startKg: number;
  endKg: number;
  changeKg: number;
  days: number;
  phase: BodyPhase | null;
  /** What the phase's pace planned over the same days; null without a phase covering them. */
  plannedKg: number | null;
  /** Null without a phase: no direction is "best" then. */
  verdict: WeightVerdict | null;
};

type TapeChange = { site: SiteId; fromCm: number; toCm: number; changeCm: number };
type TapeHighlights = { best: TapeChange | null; wrongWay: TapeChange | null; sites: number };

type PhotoEnd = {
  checkinId: string;
  date: string;
  media: { id: string; kind: ProgressMediaKind; thumbUri: string; durationMs: number | null };
};
type PhotoPair = { first: PhotoEnd; last: PhotoEnd; checkins: number };

type NutritionHighlights = {
  daysLogged: number;
  /** Days gone by with nothing logged or marked unknown: left out of every average, and said. */
  daysUnknown: number;
  avgKcal: number;
  avgProteinG: number;
  /** The phase's targets on the counted days, averaged; null when no phase ran on them. */
  targetKcal: number | null;
  targetProteinG: number | null;
};

export type Highlights = {
  period: Period;
  closed: boolean;
  training: TrainingTotals | null;
  bestMonth: BestMonth | null;
  bestSession: BestSession | null;
  consistency: Consistency | null;
  records: { count: number; top: RecordLine[] } | null;
  gains: LiftChange[];
  drops: LiftChange[];
  weight: WeightTrend | null;
  tape: TapeHighlights | null;
  photos: PhotoPair | null;
  nutrition: NutritionHighlights | null;
  anomalies: EffortAnomaly[];
  /** Anything at all to show. */
  empty: boolean;
};

/* ── Thresholds, with their reasons ──────────────────────────────────────── */

/** A lift reads a change once it has this many sessions with an estimate: the trends' rule. */
const MIN_LIFT_SESSIONS = 4;
/** A drop is said only past this: twice normal variation, so a bad day is never a "downgrade". */
const DROP_THRESHOLD = 0.05;
/** Lists stay short: one idea per card. */
const TOP = 3;
const TOP_ANOMALIES = 5;
/** Adherence is read once this many planned days were marked trained or missed. */
const MIN_MARKED_DAYS = 4;
/** Weekly averages at least this far apart, so the two weeks never overlap. */
const MIN_WEIGHT_SPAN_DAYS = 14;
/** A weekly average moving less than this is flat (water and food move a day ±1 kg). */
const FLAT_KG = 0.3;
/** On maintenance or a recomp, within this share of the start is on track. */
const MAINTAIN_SHARE = 0.01;
/** A tape change under this is the tape, not the body. */
const TAPE_NOISE_CM = 0.5;
/** Fat is stored and lost first here: down is the good way on any phase but a bulk. */
const FAT_SITES: ReadonlySet<string> = new Set(['waist', 'hips']);
/** Says nothing about a phase either way. */
const NEUTRAL_SITES: ReadonlySet<string> = new Set(['neck']);
const KNOWN_SITES: ReadonlySet<string> = new Set(MEASUREMENT_SITES.map((s) => s.id));

/* ── Blocks ──────────────────────────────────────────────────────────────── */

const inRange = (date: string, r: { from: string; to: string }) => date >= r.from && date < r.to;

type Session = HighlightSources['sessions'][number] & { date: string };

const trainingTotals = (sessions: readonly Session[]): TrainingTotals | null => {
  if (!sessions.length) return null;
  const durations = sessions.flatMap((s) => (s.durationSeconds ? [s.durationSeconds] : []));
  return {
    sessions: sessions.length,
    sets: sessions.reduce((n, s) => n + s.setCount, 0),
    volumeKg: sessions.reduce((n, s) => n + s.volumeKg, 0),
    seconds: durations.length ? durations.reduce((a, b) => a + b, 0) : null,
    days: new Set(sessions.map((s) => s.date)).size,
  };
};

/** A year's month with the most sessions (then the most volume); only once two months trained. */
const bestMonthOf = (period: Period, sessions: readonly Session[]): BestMonth | null => {
  if (period.kind !== 'year') return null;
  const months = new Map<string, BestMonth>();
  for (const s of sessions) {
    const month = monthOf(s.date);
    const m = months.get(month) ?? { month, sessions: 0, volumeKg: 0 };
    m.sessions += 1;
    m.volumeKg += s.volumeKg;
    months.set(month, m);
  }
  if (months.size < 2) return null;
  return [...months.values()].sort(
    (a, b) => b.sessions - a.sessions || b.volumeKg - a.volumeKg || a.month.localeCompare(b.month),
  )[0];
};

/** The session that moved the most: volume, then sets. */
const bestSessionOf = (sessions: readonly Session[]): BestSession | null => {
  const best = [...sessions]
    .filter((s) => s.setCount > 0)
    .sort((a, b) => b.volumeKg - a.volumeKg || b.setCount - a.setCount)[0];
  return best
    ? {
        logId: best.id,
        date: best.date,
        dayName: best.dayName,
        volumeKg: best.volumeKg,
        sets: best.setCount,
      }
    : null;
};

const consistencyOf = (
  sessions: readonly Session[],
  days: HighlightSources['trainingDays'],
  range: { from: string; to: string },
): Consistency | null => {
  if (!sessions.length) return null;
  const mondays = [
    ...new Set(sessions.map((s) => localDateKey(mondayOf(dateFromKey(s.date))))),
  ].sort();
  let longest = 0;
  let run = 0;
  mondays.forEach((m, i) => {
    run = i && daysBetween(mondays[i - 1], m) === 7 ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  const marked = days.filter((d) => inRange(d.date, range));
  const trained = marked.filter((d) => d.status === 'trained').length;
  const missed = marked.filter((d) => d.status === 'skipped').length;
  return {
    weeksTrained: mondays.length,
    longestWeekRun: longest,
    adherence:
      trained + missed >= MIN_MARKED_DAYS
        ? { trained, missed, share: trained / (trained + missed) }
        : null,
  };
};

const recordsOf = (
  sessions: readonly Session[],
  records: HighlightSources['records'],
): Highlights['records'] => {
  const lines: RecordLine[] = sessions.flatMap((s) =>
    (records.get(s.id) ?? []).map((r) => ({ ...r, date: s.date })),
  );
  if (!lines.length) return null;
  // The strongest kind first (a best estimated max, then a weight, then reps), newest within it.
  const rank = { e1rm: 0, weight: 1, reps: 2 } as const;
  const top = [...lines]
    .sort((a, b) => rank[a.record.kind] - rank[b.record.kind] || b.date.localeCompare(a.date))
    .slice(0, TOP);
  return { count: lines.length, top };
};

/**
 * Each lift's change across the period, the trends' way (`mostImproved`): the
 * best estimate of its LAST two sessions against the best of its FIRST two at
 * comparable sets, so one bad day at either end decides nothing.
 */
export const liftChanges = (
  byExercise: ReadonlyMap<string, readonly RatedSession[]>,
  loadless: (exerciseId: string) => boolean,
): LiftChange[] => {
  const out: LiftChange[] = [];
  for (const [exerciseId, sessions] of byExercise) {
    const free = loadless(exerciseId);
    const rated = sessions.filter((s) => bestStrength(s.sets, trendEstimate, free) != null);
    if (rated.length < MIN_LIFT_SESSIONS) continue;
    const last = bestStrength(
      rated.slice(-2).flatMap((s) => s.sets),
      trendEstimate,
      free,
    );
    if (!last) continue;
    const first = bestStrength(
      rated
        .slice(0, 2)
        .flatMap((s) => s.sets)
        .filter((set) => comparable(set, last)),
      trendEstimate,
      free,
    );
    if (!first || first.s <= 0) continue;
    out.push({
      exerciseId,
      firstKg: first.s,
      lastKg: last.s,
      change: last.s / first.s - 1,
      sessions: rated.length,
    });
  }
  return out;
};

/** The phase running on `date`: started by then, not ended before it, the newest start winning. */
const phaseOn = (goals: readonly Goal[], date: string): Goal | null => {
  let found: Goal | null = null;
  for (const g of goals) {
    if (g.startDate > date) continue;
    if (g.endedAt && localDateKey(g.endedAt) < date) continue;
    if (!found || g.startDate > found.startDate) found = g;
  }
  return found;
};

const average = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/**
 * The period's weight as weekly averages: the 7 days from its first weigh-in
 * against the 7 days to its last, each needing `MIN_WEIGH_INS` (a thin week is
 * never judged), at least two weeks apart. Judged by the phase running at the
 * end: a cut goes down, a bulk up, maintenance and a recomp hold.
 */
const weightTrendOf = (
  weighIns: HighlightSources['weighIns'],
  goals: readonly Goal[],
  range: { from: string; to: string },
): WeightTrend | null => {
  const days = weighIns
    .flatMap((w) =>
      w.weightKg != null && inRange(w.date, range) ? [{ date: w.date, kg: w.weightKg }] : [],
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < MIN_WEIGH_INS * 2) return null;
  const firstDay = days[0].date;
  const lastDay = days[days.length - 1].date;
  const span = daysBetween(firstDay, lastDay);
  if (span < MIN_WEIGHT_SPAN_DAYS) return null;
  const head = days.filter((d) => d.date < addDays(firstDay, 7));
  const tail = days.filter((d) => d.date > addDays(lastDay, -7));
  if (head.length < MIN_WEIGH_INS || tail.length < MIN_WEIGH_INS) return null;
  const startKg = average(head.map((d) => d.kg));
  const endKg = average(tail.map((d) => d.kg));
  const changeKg = endKg - startKg;
  const goal = phaseOn(goals, lastDay);
  const covers = goal != null && goal.startDate <= firstDay;
  const verdict = ((): WeightVerdict | null => {
    if (!goal) return null;
    if (goal.phase === 'maintain' || goal.phase === 'recomp')
      return Math.abs(changeKg) <= Math.max(FLAT_KG, startKg * MAINTAIN_SHARE)
        ? 'onTrack'
        : 'otherWay';
    if (Math.abs(changeKg) < FLAT_KG) return 'flat';
    const down = changeKg < 0;
    return (goal.phase === 'cut') === down ? 'onTrack' : 'otherWay';
  })();
  return {
    startKg,
    endKg,
    changeKg,
    days: span,
    phase: goal?.phase ?? null,
    plannedKg: covers ? goal.rateKgPerWeek * (span / 7) : null,
    verdict,
  };
};

/**
 * Which way a site's change reads on a phase: +1 good, −1 the wrong way, 0
 * neither. The fat sites (waist, hips) are good going down on anything but a
 * bulk, where up is expected; every other site is good going up (muscle),
 * except on a cut, where losing some is expected. The neck says nothing.
 */
const siteDirection = (site: string, phase: BodyPhase | null, changeCm: number): -1 | 0 | 1 => {
  if (NEUTRAL_SITES.has(site) || Math.abs(changeCm) < TAPE_NOISE_CM) return 0;
  const up = changeCm > 0;
  if (FAT_SITES.has(site)) {
    if (!up) return 1;
    return phase === 'bulk' ? 0 : -1;
  }
  if (up) return 1;
  return phase === 'cut' ? 0 : -1;
};

const tapeOf = (
  tape: HighlightSources['tape'],
  goals: readonly Goal[],
  range: { from: string; to: string },
): TapeHighlights | null => {
  const bySite = new Map<string, { date: string; valueCm: number }[]>();
  for (const r of tape) {
    if (!inRange(r.date, range) || !KNOWN_SITES.has(r.site)) continue;
    bySite.set(r.site, [...(bySite.get(r.site) ?? []), r]);
  }
  const changes: (TapeChange & { direction: number })[] = [];
  for (const [site, rows] of bySite) {
    if (rows.length < 2) continue;
    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const changeCm = last.valueCm - first.valueCm;
    const phase = phaseOn(goals, last.date)?.phase ?? null;
    changes.push({
      site: site as SiteId,
      fromCm: first.valueCm,
      toCm: last.valueCm,
      changeCm,
      direction: siteDirection(site, phase, changeCm),
    });
  }
  if (!changes.length) return null;
  const pick = (direction: number) =>
    changes
      .filter((c) => c.direction === direction)
      .sort((a, b) => Math.abs(b.changeCm) - Math.abs(a.changeCm))
      .map(({ direction: _d, ...c }) => c)[0] ?? null;
  return { best: pick(1), wrongWay: pick(-1), sites: changes.length };
};

/** The front pose where there is one, else the first photo, else the first clip. */
const coverOf = (items: HighlightSources['media']) =>
  items.find((m) => m.kind === 'photo' && m.pose === 'front') ??
  items.find((m) => m.kind === 'photo') ??
  items[0];

const photosOf = (
  checkins: HighlightSources['checkins'],
  media: HighlightSources['media'],
  range: { from: string; to: string },
): PhotoPair | null => {
  const withMedia = checkins
    .filter((c) => inRange(c.date, range))
    .flatMap((c) => {
      const items = media
        .filter((m) => m.checkinId === c.id)
        .sort((a, b) => a.takenAt.getTime() - b.takenAt.getTime());
      const cover = coverOf(items);
      return cover
        ? [
            {
              checkinId: c.id,
              date: c.date,
              media: {
                id: cover.id,
                kind: cover.kind,
                thumbUri: cover.thumbUri,
                durationMs: cover.durationMs,
              },
            },
          ]
        : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.checkinId.localeCompare(b.checkinId));
  if (withMedia.length < 2) return null;
  return { first: withMedia[0], last: withMedia[withMedia.length - 1], checkins: withMedia.length };
};

/** Each day's target that day: the phase's now, less every adjustment made after it. */
const targetsOn = (goals: readonly Goal[], date: string) => {
  const goal = phaseOn(goals, date);
  if (!goal) return null;
  const later = (goal.adjustments ?? []).filter((a) => a.date > date);
  return {
    kcal: goal.targetKcal - later.reduce((sum, a) => sum + a.kcalDelta, 0),
    proteinG: goal.proteinG,
  };
};

/**
 * The diary across the period's days gone by, read as the weekly report
 * reads it: a day counts when food was logged and not marked unknown, or it
 * was marked fasted (a real 0); a past day with nothing, or one marked
 * unknown, is left out of every average and counted so the page can say so.
 */
const nutritionOf = (
  food: HighlightSources['food'],
  marks: HighlightSources['marks'],
  goals: readonly Goal[],
  range: { from: string; to: string },
  today: string,
): NutritionHighlights | null => {
  const eaten = new Map(food.map((f) => [f.date, f]));
  const marked = new Map<string, DayMarkStatus>();
  for (const m of marks)
    if (m.kind === 'food' && (m.status === 'unknown' || m.status === 'fasted'))
      marked.set(m.date, m.status);
  const counted: { kcal: number; proteinG: number; target: ReturnType<typeof targetsOn> }[] = [];
  let unknown = 0;
  for (let day = range.from; day < range.to && day <= today; day = addDays(day, 1)) {
    const entry = eaten.get(day);
    const state = foodDayState({
      date: day,
      today,
      entries: entry?.entries ?? 0,
      mark: marked.get(day),
    });
    if (countsFood(state))
      counted.push({
        kcal: state === 'fasted' ? 0 : (entry?.kcal ?? 0),
        proteinG: state === 'fasted' ? 0 : (entry?.proteinG ?? 0),
        target: targetsOn(goals, day),
      });
    else if (isUnknownDay(state)) unknown += 1;
  }
  if (!counted.length) return null;
  const targeted = counted.flatMap((d) => (d.target ? [d.target] : []));
  return {
    daysLogged: counted.length,
    daysUnknown: unknown,
    avgKcal: average(counted.map((d) => d.kcal)),
    avgProteinG: average(counted.map((d) => d.proteinG)),
    targetKcal: targeted.length ? average(targeted.map((d) => d.kcal)) : null,
    targetProteinG: targeted.length ? average(targeted.map((d) => d.proteinG)) : null,
  };
};

/* ── The page ────────────────────────────────────────────────────────────── */

export const buildHighlights = (s: HighlightSources): Highlights => {
  const range = periodRange(s.period);
  const sessions: Session[] = s.sessions
    .flatMap((x) => (x.completedAt ? [{ ...x, date: localDateKey(x.completedAt) }] : []))
    .filter((x) => inRange(x.date, range));
  const changes = liftChanges(s.byExercise, s.loadless);
  const fromMs = dateFromKey(range.from).getTime();
  const toMs = dateFromKey(range.to).getTime();
  const out = {
    period: s.period,
    closed: isClosed(s.period, s.today),
    training: trainingTotals(sessions),
    bestMonth: bestMonthOf(s.period, sessions),
    bestSession: bestSessionOf(sessions),
    consistency: consistencyOf(sessions, s.trainingDays, range),
    records: recordsOf(sessions, s.records),
    gains: changes
      .filter((c) => c.change >= NORMAL_VARIATION)
      .sort((a, b) => b.change - a.change)
      .slice(0, TOP),
    drops: changes
      .filter((c) => c.change <= -DROP_THRESHOLD)
      .sort((a, b) => a.change - b.change)
      .slice(0, TOP),
    weight: weightTrendOf(s.weighIns, s.goals, range),
    tape: tapeOf(s.tape, s.goals, range),
    photos: photosOf(s.checkins, s.media, range),
    nutrition: nutritionOf(s.food, s.marks, s.goals, range, s.today),
    anomalies: effortAnomalies(s.byExercise, { failureByDesign: s.failureByDesign })
      .filter((a) => anomalyEnd(a) >= fromMs && anomalyEnd(a) < toMs)
      .slice(0, TOP_ANOMALIES),
  };
  const empty =
    !out.training &&
    !out.weight &&
    !out.tape &&
    !out.photos &&
    !out.nutrition &&
    !out.anomalies.length;
  return { ...out, empty };
};
