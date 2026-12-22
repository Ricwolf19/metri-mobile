import { DAY_MS } from '@/lib/date';

import {
  COMPARABLE_N,
  NORMAL_VARIATION,
  strengthOf,
  type RatedSession,
  type RatedSet,
} from './strength';

/**
 * Effort reports that do not add up (owner's request, 2026-12-21). Per
 * exercise, across sessions, the effort the lifter logged is read against the
 * load and the reps it came with. Pure: the repos hand rated sessions in
 * (`rateSessions`, warm-ups already out, oldest first) and the words are
 * written at render (`effort-anomaly-copy.ts`). Nothing here is a diagnosis:
 * every finding is a pattern, said with "may", with one thing to try.
 *
 * Each session is read through its TOP working set — the heaviest, then the
 * most reps, then the first logged (the freshest) — the set a lifter compares
 * from one week to the next. Only rated sets count (an unrated set reads as if
 * to failure, `rateSet`, which would invent every pattern below), and a pair
 * of sessions compares only when it is close in time (`MAX_GAP_DAYS`) and in
 * reps (`COMPARABLE_N`, the strength estimate's own band): a layoff or a new
 * rep range is a change of plan, not a reading.
 *
 * The four kinds, conservative on purpose (a false alarm teaches the lifter to
 * ignore the check):
 * - `underestimated` (the owner's core case): the load went up at as many reps
 *   or more, or the reps went up at the same load, and the reserve logged did
 *   NOT go down. More work at the same effort, twice in a row (`MIN_PAIRS`,
 *   three sessions), says the earlier reserve was called low — lifters under-
 *   call it by about a rep (Halperin 2022) — and the lifter can likely add
 *   weight faster. A set to failure is a measurement, never an estimate: a
 *   pair starting from one is never flagged, and a "5+" start is a lower
 *   bound, so it is skipped too.
 * - `harder`: at the same load or less, fewer reps AND less in reserve, the
 *   estimate down past normal variation (`NORMAL_VARIATION`, 3 %), twice in a
 *   row. Fatigue or recovery (sleep, food, stress) — said as a possibility.
 * - `tooLight`: every working set 4 or more in reserve (`TOO_LIGHT_RIR`) for
 *   `TOO_LIGHT_SESSIONS` sessions spanning at least `TOO_LIGHT_SPAN_DAYS`, so
 *   a planned deload week (one or two sessions inside a week) never reads.
 * - `alwaysFailure`: every working set to failure for `FAILURE_SESSIONS`
 *   sessions spanning at least three weeks. Never flagged where the plan asks
 *   for it (`failureByDesign`: the beginner presets send every set to failure
 *   on purpose, owner's call 2026-12-01).
 * Severity is `medium` once a pattern runs longer (`*_MEDIUM`); it orders the
 * findings and picks the words, never a colour of alarm.
 * @see src/features/training/AGENTS.md "Effort anomalies"
 */

/** Two weights this close are the same weight (a lb plate stored in kg). */
const WEIGHT_EPS = 0.01;
/** A pair of sessions further apart than this says nothing about the reserve: a layoff. */
const MAX_GAP_DAYS = 21;
/** Consecutive incoherent pairs before `underestimated` or `harder` is said (three sessions). */
const MIN_PAIRS = 2;
/** …and from this many the pattern is a strong one. */
const PAIRS_MEDIUM = 3;
/** Every working set at least this far from failure reads as too light. */
const TOO_LIGHT_RIR = 4;
const TOO_LIGHT_SESSIONS = 3;
/** Wider than a deload week: one easy week is a plan, not a pattern. */
const TOO_LIGHT_SPAN_DAYS = 10;
const TOO_LIGHT_MEDIUM = 5;
const FAILURE_SESSIONS = 4;
const FAILURE_SPAN_DAYS = 21;
const FAILURE_MEDIUM_DAYS = 42;

export type EffortAnomalyKind = 'underestimated' | 'harder' | 'tooLight' | 'alwaysFailure';
type AnomalySeverity = 'low' | 'medium';

/** A session's top working set, as the finding names it. */
export type AnomalySet = {
  weightKg: number;
  reps: number;
  /** Reps in reserve as read: 0 is failure, 5 the open "5+" (`RIR_OPEN_END`). */
  rir: number;
};

type AnomalySession = { logId: string; at: number; top: AnomalySet };

export type EffortAnomaly = {
  exerciseId: string;
  kind: EffortAnomalyKind;
  severity: AnomalySeverity;
  /** The sessions the pattern spans, oldest first (at least three for every kind). */
  sessions: AnomalySession[];
};

/** The set a session is compared by: heaviest, then most reps, then the first logged. */
export const topSet = (sets: readonly RatedSet[]): RatedSet | null =>
  sets.reduce<RatedSet | null>(
    (best, s) =>
      !best ||
      s.weightKg > best.weightKg + WEIGHT_EPS ||
      (Math.abs(s.weightKg - best.weightKg) <= WEIGHT_EPS && s.reps > best.reps)
        ? s
        : best,
    null,
  );

const asSet = (s: RatedSet): AnomalySet => ({ weightKg: s.weightKg, reps: s.reps, rir: s.rir });

const sameWeight = (a: RatedSet, b: RatedSet) => Math.abs(a.weightKg - b.weightKg) <= WEIGHT_EPS;

/** Both rated, the reps in one band: the pair reads the same kind of set. */
const comparablePair = (a: RatedSet, b: RatedSet): boolean =>
  a.logged && b.logged && a.reps > 0 && b.reps > 0 && Math.abs(a.reps - b.reps) <= COMPARABLE_N;

/**
 * More work at no less reserve: heavier at as many reps or more, or more reps
 * at the same weight, and the reserve not down. `a` neither to failure (a
 * measurement) nor "5+" (a lower bound).
 */
export const underCalled = (a: RatedSet, b: RatedSet): boolean => {
  if (!comparablePair(a, b) || a.rir <= 0 || a.open) return false;
  const more =
    (b.weightKg > a.weightKg + WEIGHT_EPS && b.reps >= a.reps) ||
    (sameWeight(a, b) && b.reps > a.reps);
  return more && b.rir >= a.rir;
};

/**
 * Less done at no more load: fewer reps and less in reserve at the same
 * weight or lighter, the estimate down past normal variation.
 */
export const wentHarder = (a: RatedSet, b: RatedSet): boolean => {
  if (!comparablePair(a, b) || a.open || b.open) return false;
  if (b.weightKg > a.weightKg + WEIGHT_EPS || b.reps >= a.reps || b.rir >= a.rir) return false;
  if (a.weightKg <= 0 || b.weightKg <= 0) return true;
  return strengthOf(b.weightKg, b.n) / strengthOf(a.weightKg, a.n) - 1 <= -NORMAL_VARIATION;
};

type Read = { session: RatedSession; top: RatedSet };

const toSession = ({ session, top }: Read): AnomalySession => ({
  logId: session.logId,
  at: session.finishedAt,
  top: asSet(top),
});

/** Maximal runs of consecutive pairs passing `test`, as the sessions they join. */
const pairRuns = (
  reads: readonly Read[],
  test: (a: RatedSet, b: RatedSet) => boolean,
): Read[][] => {
  const runs: Read[][] = [];
  let run: Read[] = [];
  for (let i = 1; i < reads.length; i++) {
    const a = reads[i - 1];
    const b = reads[i];
    const ok =
      b.session.finishedAt - a.session.finishedAt <= MAX_GAP_DAYS * DAY_MS && test(a.top, b.top);
    if (ok) run = run.length ? [...run, b] : [a, b];
    else {
      if (run.length) runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  return runs;
};

/** Maximal runs of consecutive sessions every one of whose working sets passes `test`. */
const sessionRuns = (reads: readonly Read[], test: (s: RatedSet) => boolean): Read[][] => {
  const runs: Read[][] = [];
  let run: Read[] = [];
  for (const r of reads) {
    const prev = run[run.length - 1];
    const close = !prev || r.session.finishedAt - prev.session.finishedAt <= MAX_GAP_DAYS * DAY_MS;
    const every = r.session.sets.length > 0 && r.session.sets.every((s) => s.logged && test(s));
    if (every && close) run.push(r);
    else {
      if (run.length) runs.push(run);
      run = every ? [r] : [];
    }
  }
  if (run.length) runs.push(run);
  return runs;
};

const spanDays = (run: readonly Read[]): number =>
  (run[run.length - 1].session.finishedAt - run[0].session.finishedAt) / DAY_MS;

/**
 * Every pattern in one exercise's sessions (oldest first), each kind's runs in
 * the order they happened. Runs of one kind never overlap; two kinds may share
 * sessions.
 */
export const exerciseAnomalies = (
  exerciseId: string,
  sessions: readonly RatedSession[],
  opts: { failureByDesign?: boolean } = {},
): EffortAnomaly[] => {
  const reads: Read[] = sessions.flatMap((session) => {
    const top = topSet(session.sets);
    return top ? [{ session, top }] : [];
  });
  const out: EffortAnomaly[] = [];
  const push = (kind: EffortAnomalyKind, run: readonly Read[], medium: boolean) =>
    out.push({
      exerciseId,
      kind,
      severity: medium ? 'medium' : 'low',
      sessions: run.map(toSession),
    });
  for (const run of pairRuns(reads, underCalled))
    if (run.length - 1 >= MIN_PAIRS) push('underestimated', run, run.length - 1 >= PAIRS_MEDIUM);
  for (const run of pairRuns(reads, wentHarder))
    if (run.length - 1 >= MIN_PAIRS) push('harder', run, run.length - 1 >= PAIRS_MEDIUM);
  for (const run of sessionRuns(reads, (s) => s.rir >= TOO_LIGHT_RIR))
    if (run.length >= TOO_LIGHT_SESSIONS && spanDays(run) >= TOO_LIGHT_SPAN_DAYS)
      push('tooLight', run, run.length >= TOO_LIGHT_MEDIUM);
  if (!opts.failureByDesign)
    for (const run of sessionRuns(reads, (s) => s.rir === 0))
      if (run.length >= FAILURE_SESSIONS && spanDays(run) >= FAILURE_SPAN_DAYS)
        push('alwaysFailure', run, spanDays(run) >= FAILURE_MEDIUM_DAYS);
  return out;
};

const SEVERITY_RANK: Record<AnomalySeverity, number> = { medium: 0, low: 1 };

/** The newest session a finding reaches. */
export const anomalyEnd = (a: EffortAnomaly): number => a.sessions[a.sessions.length - 1].at;

/** Stronger first, then the most recent: the order every list shows them in. */
export const byWeight = (a: EffortAnomaly, b: EffortAnomaly): number =>
  SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || anomalyEnd(b) - anomalyEnd(a);

/** Every exercise's findings, ordered (`byWeight`). */
export const effortAnomalies = (
  byExercise: ReadonlyMap<string, readonly RatedSession[]>,
  opts: { failureByDesign?: boolean } = {},
): EffortAnomaly[] =>
  [...byExercise].flatMap(([id, sessions]) => exerciseAnomalies(id, sessions, opts)).sort(byWeight);

/**
 * The findings still standing: each exercise's run that reaches its newest
 * session, that session within `withinDays` of `now`. A pattern the lifter
 * already broke (the next session read true) is history, not advice.
 */
export const currentAnomalies = (
  byExercise: ReadonlyMap<string, readonly RatedSession[]>,
  opts: { now: number; withinDays: number; failureByDesign?: boolean },
): EffortAnomaly[] =>
  [...byExercise]
    .flatMap(([id, sessions]) => {
      const last = sessions[sessions.length - 1];
      if (!last || last.finishedAt < opts.now - opts.withinDays * DAY_MS) return [];
      return exerciseAnomalies(id, sessions, opts).filter((a) => anomalyEnd(a) === last.finishedAt);
    })
    .sort(byWeight);

/** The in-session note: what the set just logged says against last time. */
export type LiveEffortNote =
  | { kind: 'underestimated'; setNumber: number; before: AnomalySet; now: AnomalySet }
  | { kind: 'harder'; sets: number };

/** Sets of today that read harder than last time's before the session says so. */
const LIVE_HARDER_SETS = 2;

/**
 * The note on the exercise in the session, set by set against the same set
 * of the previous session (both working sets, in order): a set that did more
 * work at no less reserve (`underCalled`, the newest one named), else — only
 * once two sets read so — sets that went harder at no more load. One set is
 * enough for the gentle in-session line, which says "may"; the reports wait
 * for the pattern (`MIN_PAIRS`). Null when last time is further back than
 * `MAX_GAP_DAYS` or nothing compares.
 */
export const liveEffortNote = (
  previous: { at: number; sets: readonly RatedSet[] } | null,
  today: readonly RatedSet[],
  now: number,
): LiveEffortNote | null => {
  if (!previous || now - previous.at > MAX_GAP_DAYS * DAY_MS) return null;
  let under: LiveEffortNote | null = null;
  let harder = 0;
  today.forEach((set, i) => {
    const before = previous.sets[i];
    if (!before) return;
    if (underCalled(before, set))
      under = { kind: 'underestimated', setNumber: i + 1, before: asSet(before), now: asSet(set) };
    else if (wentHarder(before, set)) harder++;
  });
  if (under) return under;
  return harder >= LIVE_HARDER_SETS ? { kind: 'harder', sets: harder } : null;
};
