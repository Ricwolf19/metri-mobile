import type { Equipment, LoadDetail } from '@/db/schema';

import { RIR_OPEN_END } from './effort-mode';

/**
 * ONE strength estimate for records, progress and comparisons: an
 * effort-adjusted index `S = weight × (1 + n / 30)`, where
 * `n = reps + reps in reserve` is the reps the set could have reached (Epley
 * on the reps to failure; a single to failure is the weight itself, as the
 * 1RM calculator and the RIR chart read it). Nothing else computes an e1RM.
 * `weight_kg` is the number the lifter names (one dumbbell, one side, a stack,
 * a bar total), so S is an index PER EXERCISE, compared only with itself.
 * Pure: the repos hand rows in.
 *
 * The constants, and what fixes them:
 * - `E1RM_MAX_N` 12: the record apps stop at 12; rating error stays small to
 *   12 reps and grows eightfold past it (Halperin 2022), and the equations
 *   degrade from the 10RM on (Reynolds 2006).
 * - `RELIABLE_RIR` 3: ratings past 3 in reserve are imprecise (Helms 2016;
 *   Hackett 2017 holds ±1 rep only to 3 on the leg press).
 * - `TREND_MAX_RIR` 4, `TREND_MAX_N` 20: about a rep of error up to 5 from
 *   failure (Hackett); past 20 reps the error is several reps (Zourdos 2021)
 *   and the set measures endurance. "5+" is unbounded, never an estimate.
 * - `COMPARABLE_N` ±3, `COMPARABLE_RIR` ±2: strength is load-specific (Lopez
 *   2021), and lifters under-call their reserve by about a rep (Halperin), so
 *   a failure set against a RIR-3 one compares the rating, not the lifter.
 * - `NORMAL_VARIATION` 3 %: a trained lifter's max moves 3.3 % from one
 *   session to the next, an untrained one's 5.5 % (Grgic 2020).
 * @see src/features/training/AGENTS.md
 */

/** Past this many reps to failure a set says too little about a max to claim one. */
const E1RM_MAX_N = 12;
/** Past this reserve a rating is too rough to claim a max. */
const RELIABLE_RIR = 3;
/** Past this reserve, or this many reps to failure, a set says nothing about a trend. */
const TREND_MAX_RIR = 4;
const TREND_MAX_N = 20;
/** Two readings compare when their reps to failure and their reserve are this close. */
export const COMPARABLE_N = 3;
const COMPARABLE_RIR = 2;
/** A change smaller than this is the day, not the lifter: never called progress. */
export const NORMAL_VARIATION = 0.03;
/** Epley's divisor: each rep to failure is worth a thirtieth of the weight. */
const EPLEY_DIVISOR = 30;
/** The top of the RPE scale: RPE 10 is failure, so the reserve is what is left under it. */
const RPE_MAX = 10;

/** The reps in reserve an RPE names: RPE 8 is 2 left. */
const rirOfRpe = (rpe: number): number => RPE_MAX - rpe;

/**
 * Equipment whose number is not the load: body mass is not in `weight_kg`, and
 * a band's rating is no load either (its pull changes along the rep). They
 * record weight (what was added) and reps, never an estimated max.
 */
const LOADLESS_EQUIPMENT: ReadonlySet<Equipment> = new Set<Equipment>(['bodyweight', 'band']);

export const isLoadless = (equipment: Equipment | null | undefined): boolean =>
  equipment != null && LOADLESS_EQUIPMENT.has(equipment);

/** What a logged working set carries for the estimate (a `set_logs` row, or part of one). */
export type SetReading = {
  weightKg: number;
  reps: number;
  rir: number | null;
  isFailure: boolean;
  /** Legacy RPE, read only where no RIR was stored. */
  rpe?: number | null;
  load?: LoadDetail | null;
  createdAt: Date;
};

/** A working set with its effort read: the input of every estimate. */
export type RatedSet = {
  weightKg: number;
  reps: number;
  /** Reps in reserve as read (failure 0, "5+" 5, unrated 0). */
  rir: number;
  /** The lifter said how hard it was; an unrated set reads as if to failure. */
  logged: boolean;
  /** "5+": a lower bound on the reserve, never a reading. */
  open: boolean;
  /** Reps to failure: `reps + rir`. */
  n: number;
  load: LoadDetail | null;
  /** When it was logged, epoch ms. */
  at: number;
};

/** One session of one exercise, its sets rated, oldest first. */
export type RatedSession = {
  logId: string;
  startedAt: number;
  finishedAt: number;
  sets: RatedSet[];
};

/**
 * The effort of a logged set. Failure wins over a stored reserve; "5+" (the
 * simple scale's "easy", or a larger value an older build or an import
 * wrote) is the scale's open end; a legacy RPE reads as `10 − RPE`. A set
 * with no effort reads as if to failure — the fewest reps it allows, so an
 * unknown effort can only read LOW — and says so (`logged: false`). Simple
 * mode needs no branch: each band stores the low end of its range.
 */
export const rateSet = (row: SetReading): RatedSet => {
  const base = {
    weightKg: row.weightKg,
    reps: row.reps,
    load: row.load ?? null,
    at: row.createdAt.getTime(),
  };
  const read = (rir: number, logged: boolean): RatedSet => {
    const open = logged && rir >= RIR_OPEN_END;
    const clamped = open ? RIR_OPEN_END : Math.max(0, rir);
    return { ...base, rir: clamped, logged, open, n: row.reps + clamped };
  };
  if (row.isFailure) return read(0, true);
  if (row.rir != null) return read(row.rir, true);
  if (row.rpe != null) return read(rirOfRpe(row.rpe), true);
  return read(0, false);
};

/** One exercise's working sets of one session, in the order they were logged. */
export const rateSets = (rows: readonly SetReading[]): RatedSet[] => rows.map(rateSet);

/** Sessions as the history queries fold them (`groupSessions`), rated. */
export const rateSessions = (
  sessions: readonly {
    logId: string;
    startedAt: Date;
    completedAt: Date | null;
    sets: readonly SetReading[];
  }[],
): RatedSession[] =>
  sessions.map((s) => ({
    logId: s.logId,
    startedAt: s.startedAt.getTime(),
    finishedAt: (s.completedAt ?? s.startedAt).getTime(),
    sets: rateSets(s.sets),
  }));

/** Epley on the reps to failure; a single (or less) is the weight itself. */
const epleyFactor = (n: number): number => (n <= 1 ? 1 : 1 + n / EPLEY_DIVISOR);

export const strengthOf = (weightKg: number, n: number): number => weightKg * epleyFactor(n);

const estimate = (set: RatedSet, loadless: boolean, maxN: number, maxRir: number): number | null =>
  set.weightKg > 0 &&
  set.reps > 0 &&
  !loadless &&
  !set.open &&
  set.n <= maxN &&
  (!set.logged || set.rir <= maxRir)
    ? strengthOf(set.weightKg, set.n)
    : null;

/**
 * The estimate a MAX may be claimed from (a record's "best estimated max",
 * the exercise page's e1RM, a muscle's best, a %1RM row): at most 12 reps to
 * failure and 3 in reserve. Null for anything else, and for loadless kit.
 */
export const recordEstimate = (set: RatedSet, loadless = false): number | null =>
  estimate(set, loadless, E1RM_MAX_N, RELIABLE_RIR);

/** The estimate a TREND may read (progress, "vs last time"): up to 20 and 4. */
export const trendEstimate = (set: RatedSet, loadless = false): number | null =>
  estimate(set, loadless, TREND_MAX_N, TREND_MAX_RIR);

type Gate = (set: RatedSet, loadless?: boolean) => number | null;

/** A set's estimate with the effort it was read at, for comparing like with like. */
export type Strength = { s: number; n: number; rir: number; logged: boolean };

/**
 * The strongest set by `gate`, preferring rated sets: once any set says how
 * hard it was, the unrated ones (read as if to failure) are ignored.
 */
export const bestStrength = (
  sets: readonly RatedSet[],
  gate: Gate,
  loadless = false,
): Strength | null => {
  let rated: Strength | null = null;
  let unrated: Strength | null = null;
  for (const set of sets) {
    const s = gate(set, loadless);
    if (s == null) continue;
    const reading = { s, n: set.n, rir: set.rir, logged: set.logged };
    if (set.logged) {
      if (!rated || s > rated.s) rated = reading;
    } else if (!unrated || s > unrated.s) unrated = reading;
  }
  return rated ?? unrated;
};

/** Two readings measure the same thing: both rated or both not, similar reps to failure and reserve. */
export const comparable = (
  a: Pick<Strength, 'n' | 'rir' | 'logged'>,
  b: Pick<Strength, 'n' | 'rir' | 'logged'>,
): boolean =>
  a.logged === b.logged &&
  Math.abs(a.n - b.n) <= COMPARABLE_N &&
  Math.abs(a.rir - b.rir) <= COMPARABLE_RIR;

/** The change from `then` to `now` (0.04 = +4 %); null when either is missing or they do not compare. */
export const comparableGain = (now: Strength | null, then: Strength | null): number | null =>
  now && then && then.s > 0 && comparable(now, then) ? now.s / then.s - 1 : null;
