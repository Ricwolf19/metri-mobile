import type { LoadDetail, SetGroup } from '@/db/schema';
import { DAY_MS } from '@/lib/date';

import { RIR_OPEN_END } from './effort-mode';
import type { LoadLadder } from './load-rounding';
import { isPresetProgram } from './programs';
import {
  ASSUMED_REST_SECONDS,
  COMPARABLE_N,
  EPLEY_DIVISOR,
  fatigueAfter,
  loadFor,
  preFatigue,
  recordEstimate,
  repsToFailure,
  rirOfRpe,
  strengthOf,
  trendEstimate,
  type RatedSession,
  type RatedSet,
} from './strength';

/**
 * The live row's suggestion: a HINT, never a fill — one line the lifter may
 * take with Use. It never feeds the prefill, a draft or the notification by
 * itself, and shows only on a custom program whose switch is on
 * (`suggestionEnabled`), whatever the prefill setting. Pure.
 *
 * - Set 1 reads the nearest comparable history: the 3 most recent sessions
 *   with a set at similar reps to failure, each brought back to "fresh, first
 *   exercise" (the sets before it, their rests and the work already done on
 *   the same muscles), weighted by recency; then today's position is applied.
 * - Set 2 on adapts to the set just logged — keeping its weight while it is on
 *   target, so straight sets do not nudge a step every set — or keeps set 1's
 *   weight under a same-weight cue (Foundations' "Mismo peso" pyramids).
 * - The load is rounded DOWN onto what the gym holds (`load-rounding.ts`), and
 *   when the gym's next step is too big the hint shows the extra reps instead
 *   of an impossible jump.
 * A row naming no effort, or history that never said how hard it was, reads as
 * double progression; body weight works in reps; a %1RM row reads the max.
 *
 * It never plans progress: it solves the SAME strength for what the row asks,
 * aiming at the middle of its reps and reserve, so a lifter who repeats the plan
 * gets the same weight or a little less, and only a set that beat its target
 * reads stronger.
 */

/**
 * A program the suggestion can be switched on for: any but a built-in one
 * (owner's call, 2026-12-01: on the presets it read lighter than the lifter's
 * last session, and their sheets progress by reps and effort, the lifter's
 * call), and never a session with no program. `templateId` is the program an
 * enrollment was made from (`user_programs.program_id`).
 */
export const suggestionOffered = (templateId: string | null | undefined): boolean =>
  !!templateId && !isPresetProgram(templateId);

/**
 * Whether a session of `templateId` shows the suggestion — the live row's line
 * and the week objective's direction words: offered there, and switched on by
 * the lifter (`switchedOn`: the program ids stored by `useSuggestionSetting`).
 * Off until then.
 */
export const suggestionEnabled = (
  switchedOn: readonly string[],
  templateId: string | null | undefined,
): boolean => suggestionOffered(templateId) && switchedOn.some((id) => id === templateId);

/** History older than this says nothing about today (strength holds ~4 weeks off, then drops). */
export const SUGGESTION_LOOKBACK_DAYS = 112;
/** A suggestion whose newest evidence is older than this is labelled rough. */
const ROUGH_AFTER_DAYS = 28;
/** How many recent sessions set 1 reads, and their weights by recency. */
const RECENCY = [1, 0.5, 0.25];
/** An unrated set reads low (as if to failure); one 4 from failure is a rough call. */
const UNRATED_WEIGHT = 0.6;
const LOOSE_RIR_WEIGHT = 0.6;
const LOOSE_RIR = 4;
/** Past ±3 reps to failure the formula extrapolates: each rep further shades it 1 %, at most 5 %. */
const EXTRAPOLATION_SHADE = 0.01;
const MAX_SHADE = 0.05;
const MAX_EXTRAPOLATION_N = 12;
/** A rounded load this far under the target means the gym's next step is too big… */
const BIG_STEP = 0.95;
/** …and the hint shows up to this many reps past the range instead. */
const MAX_EXTRA_REPS = 5;
/** Two loads this close are the same load. */
const SAME_LOAD = 0.01;
/** Without an effort to solve from, set 1 repeats a set this many reps either side of the range. */
const NEAR_REPS = 2;
/** An RPE target on a half point (7.5) is met by either whole reserve beside it. */
const RPE_SLACK = 0.5;

/** How much a comparable session counts by its distance in reps to failure: half at the edge (±3). */
const nearness = (dn: number): number => 1 - dn / (2 * COMPARABLE_N);

type RowEffort =
  | { kind: 'failure' }
  | { kind: 'rir'; min: number; max: number }
  | { kind: 'rpe'; value: number }
  | { kind: 'percent'; value: number }
  | { kind: 'none' };

/** What one planned row asks for, as the suggestion reads it. */
export type RowPlan = {
  /** The set group the row comes from (its words: `effortTargetText`). */
  group: SetGroup;
  lo: number;
  hi: number;
  effort: RowEffort;
  /** The reps in reserve aimed at (the middle of the target); null when the row names none. */
  rirMid: number | null;
  /** Aiming at the middle keeps an estimate a rep off inside the range. */
  repsMid: number;
};

export const rowPlanOf = (group: SetGroup): RowPlan => {
  const lo = group.reps;
  const hi = Math.max(lo, group.repsMax ?? lo);
  const plan = { group, lo, hi, repsMid: Math.floor((lo + hi) / 2) };
  if (group.toFailure) return { ...plan, effort: { kind: 'failure' }, rirMid: 0 };
  const rirLow = group.rirMin ?? group.rirMax;
  const rirHigh = group.rirMax ?? group.rirMin;
  if (rirLow != null && rirHigh != null) {
    const [min, max] = rirLow <= rirHigh ? [rirLow, rirHigh] : [rirHigh, rirLow];
    return { ...plan, effort: { kind: 'rir', min, max }, rirMid: (min + max) / 2 };
  }
  if (group.rpe != null) {
    return {
      ...plan,
      effort: { kind: 'rpe', value: group.rpe },
      rirMid: Math.min(RIR_OPEN_END, Math.max(0, rirOfRpe(group.rpe))),
    };
  }
  if (group.percent1Rm != null) {
    return { ...plan, effort: { kind: 'percent', value: group.percent1Rm }, rirMid: null };
  }
  return { ...plan, effort: { kind: 'none' }, rirMid: null };
};

/** Every planned row's plan, in the order the card draws them (`expandRows`). */
export const rowPlans = (groups: readonly SetGroup[]): RowPlan[] =>
  groups.flatMap((g) => Array.from({ length: g.sets }, () => rowPlanOf(g)));

/** Two rows ask the same: the same reps and the same effort. */
const samePlan = (a: RowPlan, b: RowPlan): boolean =>
  a.lo === b.lo && a.hi === b.hi && JSON.stringify(a.effort) === JSON.stringify(b.effort);

export type SuggestionHistory = {
  /** The owner's completed sessions of the exercise within the lookback, newest first, with `prior`. */
  sessions: readonly RatedSession[];
  /** The newest session ever and its first working set, for "Last time …" past the lookback. */
  lastEver: { at: number; set: RatedSet } | null;
};

type SuggestionBasis = 'today' | 'history' | 'asLastTime' | 'cue' | 'max';

export type SetSuggestion =
  | {
      kind: 'load' | 'reps';
      weightKg: number;
      reps: number;
      basis: SuggestionBasis;
      /** The set it adapts (`today`), as the card numbers it. */
      fromSet: number | null;
      rough: boolean;
    }
  | { kind: 'firstTime'; aboutReps: number }
  | { kind: 'firstTimeReps' }
  | { kind: 'stale'; at: number; weightKg: number; reps: number }
  | { kind: 'needsMax' };

type Input = {
  /** The live row's plan (an extra row asks what the last planned row asked). */
  row: RowPlan;
  /** The row today's last set filled, and its number on the card. */
  anchorRow: RowPlan | null;
  anchorNumber: number | null;
  /** This exercise's working sets this session, oldest first. */
  today: readonly RatedSet[];
  history: SuggestionHistory;
  /** Earlier sets on the same muscles this session (`priorSharedSets`). */
  priorToday: number;
  plannedRestSeconds: number;
  loadless: boolean;
  sameWeightCue: boolean;
  /** A machine's saved load kind: history built the other way is another machine's numbers. */
  machineKind: LoadDetail['kind'] | null;
  loads: LoadLadder;
  /** When this session started, epoch ms. */
  now: number;
};

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** The reps a row asks for when it is not solved: its target, or the middle of its range. */
const rowReps = (row: RowPlan): number => (row.lo === row.hi ? row.lo : row.repsMid);

const weightedMean = (items: readonly { v: number; w: number }[]): number => {
  const total = items.reduce((n, i) => n + i.w, 0);
  return items.reduce((n, i) => n + i.v * i.w, 0) / total;
};

/** What the sets before `set` took from it in its session: Π (1 − fatigue), rest before the next. */
const carriedFatigue = (session: RatedSession, set: RatedSet): number => {
  let left = 1;
  for (const earlier of session.sets) {
    if (earlier.ordinal >= set.ordinal) continue;
    const next = session.sets.find((s) => s.ordinal === earlier.ordinal + 1);
    left *= 1 - fatigueAfter(earlier, next?.restBeforeSeconds ?? ASSUMED_REST_SECONDS);
  }
  return left;
};

/** A logged S brought back to "fresh, first exercise". */
const freshOf = (session: RatedSession, set: RatedSet, s: number): number =>
  s / carriedFatigue(session, set) / (1 - preFatigue(session.prior));

/** The rounded load for S* at n*, and the reps to show at it. */
const solved = (
  input: Input,
  sStar: number,
  basis: SuggestionBasis,
  fromSet: number | null,
  rough: boolean,
): SetSuggestion => {
  const { row, loads } = input;
  const rirMid = row.rirMid ?? 0;
  const wStar = loadFor(sStar, row.repsMid + rirMid);
  const weightKg = loads.roundDown(wStar);
  const predicted = Math.floor(repsToFailure(sStar, weightKg) - rirMid);
  const reps =
    weightKg < wStar * BIG_STEP
      ? clamp(predicted, row.lo, row.hi + MAX_EXTRA_REPS)
      : weightKg > wStar && weightKg <= loads.lightestKg + SAME_LOAD
        ? clamp(predicted, 1, row.hi)
        : row.lo === row.hi
          ? row.lo
          : clamp(predicted, row.lo, row.hi);
  return { kind: 'load', weightKg, reps, basis, fromSet, rough };
};

/** Double progression from one set: over the range, a step up; under it, a step down; else as it was. */
const repeated = (
  input: Input,
  set: RatedSet,
  basis: SuggestionBasis,
  fromSet: number | null,
): SetSuggestion => {
  const { row, loads } = input;
  const base = { kind: 'load' as const, basis, fromSet, rough: false };
  if (set.reps > row.hi) return { ...base, weightKg: loads.stepUp(set.weightKg), reps: row.lo };
  if (set.reps < row.lo)
    return { ...base, weightKg: loads.stepDown(set.weightKg), reps: row.repsMid };
  return { ...base, weightKg: set.weightKg, reps: clamp(set.reps, row.lo, row.hi) };
};

/** The anchor met what its row asked: reps in range and effort inside the target. */
const onTarget = (set: RatedSet, plan: RowPlan): boolean => {
  if (!set.logged || set.reps < plan.lo || set.reps > plan.hi) return false;
  switch (plan.effort.kind) {
    case 'failure':
      return set.rir === 0;
    case 'rir':
      return set.rir >= plan.effort.min && set.rir <= plan.effort.max;
    case 'rpe':
      return Math.abs(set.rir - rirOfRpe(plan.effort.value)) <= RPE_SLACK;
    default:
      return false;
  }
};

const kindOk = (input: Input) => (set: RatedSet) =>
  !input.machineKind || !set.load || set.load.kind === input.machineKind;

/** Nothing to read within the lookback: last time from long ago, else how to pick a start. */
const noHistory = (input: Input): SetSuggestion => {
  const { history, row } = input;
  const last = history.lastEver;
  if (!history.sessions.length && last && kindOk(input)(last.set)) {
    return { kind: 'stale', at: last.at, weightKg: last.set.weightKg, reps: last.set.reps };
  }
  return { kind: 'firstTime', aboutReps: Math.round(row.repsMid + (row.rirMid ?? 0)) + 1 };
};

/** Set 1 as double progression: the newest session's first set near the row's reps. */
const repeatFirst = (input: Input): SetSuggestion => {
  const { row, history } = input;
  const usable = kindOk(input);
  for (const session of history.sessions) {
    const set = session.sets.find(
      (s) =>
        usable(s) && s.weightKg > 0 && s.reps >= row.lo - NEAR_REPS && s.reps <= row.hi + NEAR_REPS,
    );
    if (set) return repeated(input, set, 'asLastTime', null);
  }
  return noHistory(input);
};

/** Set 1, solved from the nearest comparable history. */
const firstSet = (input: Input): SetSuggestion => {
  const { row, history, priorToday, loadless, now } = input;
  if (row.rirMid == null) return repeatFirst(input);
  const target = row.repsMid + row.rirMid;
  const usable = kindOk(input);
  const bySession = history.sessions.map((session) => ({
    session,
    candidates: session.sets.filter((s) => usable(s) && trendEstimate(s, loadless) != null),
  }));
  // Only unrated history (free mode, nothing picked): it can only read low, so repeat it.
  if (!bySession.some(({ candidates }) => candidates.some((s) => s.logged))) {
    return repeatFirst(input);
  }
  const nearest = bySession.flatMap(({ session, candidates }) => {
    if (!candidates.length) return [];
    // The set nearest the row's reps to failure; a tie keeps the earlier one.
    const set = candidates.reduce((best, s) =>
      Math.abs(s.n - target) < Math.abs(best.n - target) ? s : best,
    );
    const s = strengthOf(set.weightKg, set.n);
    return [{ session, set, dn: Math.abs(set.n - target), fresh: freshOf(session, set, s) }];
  });
  const weightOf = (set: RatedSet) =>
    (set.logged ? 1 : UNRATED_WEIGHT) * (set.rir === LOOSE_RIR ? LOOSE_RIR_WEIGHT : 1);
  const close = nearest.filter((r) => r.dn <= COMPARABLE_N).slice(0, RECENCY.length);
  const old = (at: number) => at < now - ROUGH_AFTER_DAYS * DAY_MS;
  let freshS: number;
  let rough: boolean;
  if (close.length) {
    freshS = weightedMean(
      close.map((r, i) => ({ v: r.fresh, w: RECENCY[i] * nearness(r.dn) * weightOf(r.set) })),
    );
    rough = old(close[0].session.startedAt);
  } else {
    // Nothing near the target: the nearest anyway, shaded because the formula extrapolates.
    const far = nearest.filter((r) => r.dn <= MAX_EXTRAPOLATION_N).slice(0, RECENCY.length);
    if (!far.length) return repeatFirst(input);
    freshS = weightedMean(
      far.map((r, i) => ({
        v: r.fresh * (1 - Math.min(MAX_SHADE, EXTRAPOLATION_SHADE * (r.dn - COMPARABLE_N))),
        w: RECENCY[i] * weightOf(r.set),
      })),
    );
    rough = true;
  }
  return solved(input, freshS * (1 - preFatigue(priorToday)), 'history', null, rough);
};

/** Set 2 on: from the set just logged here. */
const fromToday = (input: Input, anchor: RatedSet): SetSuggestion => {
  const { row, today, anchorNumber, plannedRestSeconds } = input;
  const anchorRow = input.anchorRow ?? row;
  if (input.sameWeightCue) {
    return {
      kind: 'load',
      weightKg: today[0].weightKg,
      reps: rowReps(row),
      basis: 'cue',
      fromSet: 1,
      rough: false,
    };
  }
  if (row.rirMid == null || !anchor.logged) return repeated(input, anchor, 'today', anchorNumber);
  if (onTarget(anchor, anchorRow) && samePlan(row, anchorRow)) {
    return {
      kind: 'load',
      weightKg: anchor.weightKg,
      reps: clamp(anchor.reps, row.lo, row.hi),
      basis: 'today',
      fromSet: anchorNumber,
      rough: false,
    };
  }
  // An open anchor ("5+") is a lower bound: the result errs light, on purpose.
  const sStar =
    strengthOf(anchor.weightKg, anchor.n) * (1 - fatigueAfter(anchor, plannedRestSeconds));
  return solved(input, sStar, 'today', anchorNumber, false);
};

/**
 * Body weight (or every set at 0 kg): the load is held and the reps are the
 * progression. At a held load S scales with `EPLEY_DIVISOR + n`, so a change
 * in strength is a change in the reps to failure: n' = (30 + n) × k − 30.
 */
const suggestReps = (input: Input): SetSuggestion => {
  const { row, today, history, priorToday, anchorNumber, plannedRestSeconds, now } = input;
  const anchor = today[today.length - 1];
  const held = anchor?.weightKg ?? history.sessions.find((s) => s.sets.length)?.sets[0].weightKg;
  if (held == null) return { kind: 'firstTimeReps' };
  const reps = (n: number, basis: SuggestionBasis, fromSet: number | null, rough = false) =>
    ({ kind: 'reps', weightKg: held, reps: Math.max(1, n), basis, fromSet, rough }) as const;
  const rirMid = row.rirMid;
  if (anchor) {
    const anchorRow = input.anchorRow ?? row;
    if (
      rirMid == null ||
      !anchor.logged ||
      (onTarget(anchor, anchorRow) && samePlan(row, anchorRow))
    )
      return reps(anchor.reps, 'today', anchorNumber);
    const rtf =
      (EPLEY_DIVISOR + anchor.n) * (1 - fatigueAfter(anchor, plannedRestSeconds)) - EPLEY_DIVISOR;
    return reps(Math.floor(rtf - rirMid), 'today', anchorNumber);
  }
  const atLoad = history.sessions.flatMap((session) => {
    const set = session.sets.find((s) => Math.abs(s.weightKg - held) <= SAME_LOAD);
    return set ? [{ session, set }] : [];
  });
  const rated = atLoad.filter((r) => r.set.logged).slice(0, RECENCY.length);
  if (rirMid == null || !rated.length) return reps(atLoad[0].set.reps, 'asLastTime', null);
  const fresh = weightedMean(
    rated.map((r, i) => ({
      v:
        (EPLEY_DIVISOR + r.set.n) /
          carriedFatigue(r.session, r.set) /
          (1 - preFatigue(r.session.prior)) -
        EPLEY_DIVISOR,
      w: RECENCY[i],
    })),
  );
  const rtf = (EPLEY_DIVISOR + fresh) * (1 - preFatigue(priorToday)) - EPLEY_DIVISOR;
  return reps(
    Math.floor(rtf - rirMid),
    'history',
    null,
    rated[0].session.startedAt < now - ROUGH_AFTER_DAYS * DAY_MS,
  );
};

/** A %1RM row: that share of the recent estimated max, rounded down; the row's reps. */
const suggestPercent = (input: Input, percent: number): SetSuggestion => {
  const { row, history, loads, loadless } = input;
  const usable = kindOk(input);
  const maxes = history.sessions.flatMap((session) => {
    const fresh = session.sets.flatMap((set) => {
      const s = usable(set) ? recordEstimate(set, loadless) : null;
      return s == null ? [] : [freshOf(session, set, s)];
    });
    return fresh.length ? [Math.max(...fresh)] : [];
  });
  if (!maxes.length) return { kind: 'needsMax' };
  const max = weightedMean(maxes.slice(0, RECENCY.length).map((v, i) => ({ v, w: RECENCY[i] })));
  return {
    kind: 'load',
    weightKg: loads.roundDown((percent / 100) * max),
    reps: rowReps(row),
    basis: 'max',
    fromSet: null,
    rough: false,
  };
};

export const suggestSet = (input: Input): SetSuggestion => {
  const { row, today, history, loadless } = input;
  const every = [...history.sessions.flatMap((s) => s.sets), ...today];
  if (loadless || (every.length > 0 && every.every((s) => s.weightKg <= 0))) {
    return suggestReps(input);
  }
  if (row.effort.kind === 'percent') return suggestPercent(input, row.effort.value);
  const anchor = today[today.length - 1];
  return anchor ? fromToday(input, anchor) : firstSet(input);
};
