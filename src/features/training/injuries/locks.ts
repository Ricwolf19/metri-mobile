import type { Exercise, InjuryRegion, InjurySide } from '@/db/schema';
import type { TFunction } from '@/i18n';
import { tokenHex } from '@/theme/tokens';

import { equipmentVariants, similarExercises } from '../variants';
import { EXERCISE_REGIONS, REGION_KEY, SIDE_KEY, exerciseRegions, hasSides } from './regions';

/** The lock's ink for a glyph: Tailwind's red-400, the colour of the words beside it. */
export const LOCK_HEX = tokenHex('--red-400');

/** What a lock needs to know of an active problem. */
export type ActiveProblem = {
  id: string;
  region: InjuryRegion;
  side: InjurySide | null;
  /** 'YYYY-MM-DD' it started. */
  startedOn: string;
};

/** The active problems an exercise loads (one or more): its lock. */
export type ExerciseLock = { problems: readonly ActiveProblem[] };

type Regioned = Pick<Exercise, 'id' | 'primaryMuscles' | 'category'>;

/**
 * Which of the active problems an exercise loads, or null when it loads none.
 * A soft lock (owner's call, 2026-12-10): it marks and warns, never blocks.
 */
export const lockFor = (
  regions: readonly InjuryRegion[],
  active: readonly ActiveProblem[],
): ExerciseLock | null => {
  const problems = active.filter((p) => regions.includes(p.region));
  return problems.length ? { problems } : null;
};

/** Every lock of a session or a screen, by exercise id. */
export type LockIndex = {
  /** The active problems, oldest first. */
  active: readonly ActiveProblem[];
  /** The lock on an exercise; null when it loads no active problem's region (or is unknown). */
  lockOf: (exerciseId: string) => ExerciseLock | null;
};

export const NO_LOCKS: LockIndex = { active: [], lockOf: () => null };

/**
 * The lock index over the active problems: a catalog exercise by its authored
 * regions (`EXERCISE_REGIONS`), a custom one by its muscles (`customs`, the
 * lifter's own rows). An id neither knows reaches no region.
 */
export const makeLockIndex = (
  active: readonly ActiveProblem[],
  customs: readonly Regioned[],
): LockIndex => {
  if (!active.length) return NO_LOCKS;
  const custom = new Map(customs.map((e) => [e.id, e]));
  const cache = new Map<string, ExerciseLock | null>();
  return {
    active,
    lockOf: (exerciseId) => {
      if (cache.has(exerciseId)) return cache.get(exerciseId) ?? null;
      const known = EXERCISE_REGIONS[exerciseId];
      const row = custom.get(exerciseId);
      const regions = known ? [...known] : row ? exerciseRegions(row) : [];
      const lock = lockFor(regions, active);
      cache.set(exerciseId, lock);
      return lock;
    },
  };
};

/**
 * Swap candidates that spare every active problem: an alternative that loads
 * the same region is never suggested (owner's call, 2026-12-10). Order kept.
 */
export const spareLocked = <T>(
  candidates: readonly T[],
  idOf: (candidate: T) => string,
  locks: LockIndex,
): T[] => candidates.filter((c) => !locks.lockOf(idOf(c)));

type Candidate = Pick<Exercise, 'id' | 'primaryMuscles' | 'secondaryMuscles' | 'category'>;

/**
 * What a locked exercise may become, as the swap sheet lists it: the plan's own
 * alternatives and the movement on other kit first, then other movements for
 * the same muscles — none of them loading an active problem (`spareLocked`),
 * nor anything in `exclude` (already on the split or in the session).
 */
export const sparingAlternatives = <T extends Candidate>(
  target: Candidate,
  alternativeIds: readonly string[],
  pool: readonly T[],
  locks: LockIndex,
  exclude: ReadonlySet<string> = new Set(),
): { variants: T[]; others: T[] } => {
  const byId = new Map(pool.map((e) => [e.id, e]));
  const variants = spareLocked(
    [...new Set([...alternativeIds, ...equipmentVariants(target.id)])].flatMap((id) => {
      const e = byId.get(id);
      return e && id !== target.id && !exclude.has(id) ? [e] : [];
    }),
    (e) => e.id,
    locks,
  );
  const taken = new Set([...exclude, target.id, ...variants.map((e) => e.id)]);
  return {
    variants,
    others: similarExercises(
      target,
      spareLocked(pool, (e) => e.id, locks),
      taken,
    ),
  };
};

/** A problem's name: its region, with its side where the region has two ("Knee (left side)"). */
export const problemName = (
  problem: { region: InjuryRegion; side: InjurySide | null },
  t: TFunction,
): string => {
  const region = t(REGION_KEY[problem.region]);
  // Stored text: a side this build does not know (a hand-written file) is not spoken.
  const side = problem.side ? SIDE_KEY[problem.side] : undefined;
  return side && hasSides(problem.region)
    ? t('injury.withSide', { region, side: t(side) })
    : region;
};

/** The names of the problems a lock answers to, joined for one line ("Lower back, Knee (left side)"). */
export const lockNames = (lock: ExerciseLock, t: TFunction): string =>
  lock.problems.map((p) => problemName(p, t)).join(', ');
