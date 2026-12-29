import type { Equipment, ExerciseCategory, LoadDetail } from '@/db/schema';

import { RIR_OPEN_END } from './effort-mode';
import type { ExerciseMuscles, MuscleIndex } from './muscle-load';
import { CATEGORY_HEADS, HEAD_CATEGORY, knownHeads, type MuscleHead } from './muscles';

/**
 * ONE strength estimate for records, progress, comparisons and set
 * suggestions: an effort-adjusted index `S = weight × (1 + n / 30)`, where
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
 * - Fatigue: a set costs the next one `F_SET` (6 / 4 / 3 / 1.5 % at 60 / 120 /
 *   180 / 300 s of rest, Senna 2009 and Ratamess 2007) scaled by how near
 *   failure it went; each earlier set on the same muscle group costs 1.5 %
 *   (half that through a secondary head), at most 8 % (Soares 2016,
 *   Spreuwenberg 2006). The scaling by reserve is a model, not a measurement.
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
/** The rest a logged set is assumed to have had when none was recorded. */
export const ASSUMED_REST_SECONDS = 120;
/** Epley's divisor: each rep to failure is worth a thirtieth of the weight. */
export const EPLEY_DIVISOR = 30;
/** The top of the RPE scale: RPE 10 is failure, so the reserve is what is left under it. */
const RPE_MAX = 10;

/** The reps in reserve an RPE names: RPE 8 is 2 left. */
export const rirOfRpe = (rpe: number): number => RPE_MAX - rpe;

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
  restBeforeSeconds?: number | null;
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
  /** 0-based among the session's working sets of the exercise. */
  ordinal: number;
  restBeforeSeconds: number | null;
  /** When it was logged, epoch ms. */
  at: number;
};

/** One session of one exercise, its sets rated, oldest first. */
export type RatedSession = {
  logId: string;
  startedAt: number;
  finishedAt: number;
  sets: RatedSet[];
  /** Earlier sets on the same muscle groups before the exercise began (`priorSharedSets`); 0 when not read. */
  prior: number;
};

/**
 * The effort of a logged set. Failure wins over a stored reserve; "5+" (the
 * simple scale's "easy", or a larger value an older build or an import
 * wrote) is the scale's open end; a legacy RPE reads as `10 − RPE`. A set
 * with no effort reads as if to failure — the fewest reps it allows, so an
 * unknown effort can only read LOW — and says so (`logged: false`). Simple
 * mode needs no branch: each band stores the low end of its range.
 */
export const rateSet = (row: SetReading, ordinal: number): RatedSet => {
  const base = {
    weightKg: row.weightKg,
    reps: row.reps,
    load: row.load ?? null,
    ordinal,
    restBeforeSeconds: row.restBeforeSeconds ?? null,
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
export const rateSets = (rows: readonly SetReading[]): RatedSet[] =>
  rows.map((row, i) => rateSet(row, i));

/** Sessions as the history queries fold them (`groupSessions`), rated. `prior` is left 0. */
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
    prior: 0,
  }));

/** Epley on the reps to failure; a single (or less) is the weight itself. */
export const epleyFactor = (n: number): number => (n <= 1 ? 1 : 1 + n / EPLEY_DIVISOR);

export const strengthOf = (weightKg: number, n: number): number => weightKg * epleyFactor(n);

/** The load that S allows for `n` reps to failure. */
export const loadFor = (s: number, n: number): number => s / epleyFactor(n);

/** The reps to failure S allows at `weightKg` (the inverse, for n ≥ 1). */
export const repsToFailure = (s: number, weightKg: number): number =>
  EPLEY_DIVISOR * (s / weightKg - 1);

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

/** The estimate a TREND may read (progress, "vs last time", set 1's suggestion): up to 20 and 4. */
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

/** What a set costs the next one, by the rest between them: (seconds, fraction of S). */
const F_SET: readonly (readonly [number, number])[] = [
  [60, 0.06],
  [120, 0.04],
  [180, 0.03],
  [300, 0.015],
];

/** An unrated set is assumed to have left this many in reserve when it tires the next. */
const UNRATED_FATIGUE_RIR = 2;

const restCost = (seconds: number): number => {
  const [first] = F_SET;
  const last = F_SET[F_SET.length - 1];
  if (seconds <= first[0]) return first[1];
  if (seconds >= last[0]) return last[1];
  const i = F_SET.findIndex(([at]) => at >= seconds);
  const [x0, y0] = F_SET[i - 1];
  const [x1, y1] = F_SET[i];
  return y0 + ((y1 - y0) * (seconds - x0)) / (x1 - x0);
};

/**
 * How much of S a set takes from the next set of the same exercise: the rest
 * curve, scaled by how near failure it went (a set 4 or more from failure
 * costs nothing). A model: Senna 2009's sets to failure are its anchor.
 */
export const fatigueAfter = (set: Pick<RatedSet, 'rir' | 'logged'>, restSeconds: number): number =>
  restCost(restSeconds) * Math.max(0, 1 - (set.logged ? set.rir : UNRATED_FATIGUE_RIR) / 4);

/** Each earlier set on the same muscle groups costs this much of S, up to the cap. */
const PRE_FATIGUE_PER_SET = 0.015;
const PRE_FATIGUE_CAP = 0.08;

/** What the work already done on the same muscles takes from an exercise (`priorSharedSets`). */
export const preFatigue = (prior: number): number =>
  Math.min(PRE_FATIGUE_CAP, PRE_FATIGUE_PER_SET * prior);

/** The groups an exercise works (`HEAD_CATEGORY` of its primary heads) and its secondary heads. */
type MuscleGroups = {
  groups: ReadonlySet<ExerciseCategory>;
  primary: ReadonlySet<MuscleHead>;
  secondary: ReadonlySet<MuscleHead>;
};

const NO_GROUPS: MuscleGroups = { groups: new Set(), primary: new Set(), secondary: new Set() };

/**
 * An exercise's muscle groups for position fatigue: CATEGORIES of its primary
 * heads (an incline press tires the bench: both are chest), not the heads.
 */
const muscleGroupsOf = (entry: ExerciseMuscles | undefined): MuscleGroups => {
  if (!entry) return NO_GROUPS;
  const named = knownHeads(entry.primary);
  const primary = named.length ? named : CATEGORY_HEADS[entry.category];
  return {
    groups: new Set(primary.map((h) => HEAD_CATEGORY[h])),
    primary: new Set(primary),
    secondary: new Set(knownHeads(entry.secondary).filter((h) => !primary.includes(h))),
  };
};

/** One earlier set's share: 1 on a shared group, ½ when it hit only a secondary head, else 0. */
const sharedShare = (earlier: MuscleGroups, current: MuscleGroups): number => {
  for (const g of earlier.groups) if (current.groups.has(g)) return 1;
  for (const h of earlier.primary) if (current.secondary.has(h)) return 0.5;
  return 0;
};

/**
 * The work already done on an exercise's muscles in a session: the working
 * sets of OTHER exercises logged before its first set (all of them while it
 * has none), counted 1 when they share a muscle group, ½ when they worked
 * one of its secondary heads (triceps before a bench), else 0.
 */
export const priorSharedSets = (
  sets: readonly { exerciseId: string; at: number }[],
  exerciseId: string,
  index: MuscleIndex,
): number => {
  const own = sets.filter((s) => s.exerciseId === exerciseId).map((s) => s.at);
  const startedAt = own.length ? Math.min(...own) : Number.POSITIVE_INFINITY;
  const current = muscleGroupsOf(index.get(exerciseId));
  const cache = new Map<string, MuscleGroups>();
  let prior = 0;
  for (const s of sets) {
    if (s.exerciseId === exerciseId || s.at >= startedAt) continue;
    const groups = cache.get(s.exerciseId) ?? muscleGroupsOf(index.get(s.exerciseId));
    cache.set(s.exerciseId, groups);
    prior += sharedShare(groups, current);
  }
  return prior;
};
