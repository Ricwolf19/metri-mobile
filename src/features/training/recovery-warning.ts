import type { Locale, TFunction } from '@/i18n';

import { headShares, type ExerciseMuscles } from './muscle-load';
import { muscleHeadKey, type MuscleHead } from './muscles';

/**
 * Whether the split about to start trains muscles that have had no rest day
 * since they were last worked — asked before a session, whether the day is
 * trained out of order or a carried-over split lands the day after another.
 * Informative only: the caller offers "Start anyway", it never blocks. Pure;
 * the reads are `recovery.repo.ts`. Muscles, never a split's name: "Upper A"
 * or "Side B" says nothing an author could not have named otherwise.
 * @see docs/training.md (Training a day out of order)
 */

/** Fractional sets per head: `headShares`' attribution (a prime mover 1, a helper ½) × sets. */
export type MuscleVolume = ReadonlyMap<MuscleHead, number>;

type Zone = 'upper' | 'lower';

/**
 * The half of the body each head belongs to. The trunk is left out on
 * purpose (abs, obliques, the lower back): it braces in almost every lift and
 * is ready again the next day, so counting it would read any two sessions as
 * overlapping.
 */
const ZONE: Readonly<Partial<Record<MuscleHead, Zone>>> = {
  chest: 'upper',
  upper_chest: 'upper',
  lats: 'upper',
  mid_back: 'upper',
  traps: 'upper',
  front_delts: 'upper',
  side_delts: 'upper',
  rear_delts: 'upper',
  biceps: 'upper',
  triceps: 'upper',
  forearms: 'upper',
  quads: 'lower',
  hamstrings: 'lower',
  glutes: 'lower',
  adductors: 'lower',
  calves: 'lower',
};

/**
 * Fractional sets a head needs in the recent sessions to count as TRAINED
 * there: two sets as a prime mover (one exercise's worth), or four as a
 * helper. Below that it only assisted — the triceps in three sets of bench —
 * and is ready again by the next day.
 */
const TRAINED_SETS = 2;

/**
 * Share of a SPLIT day's planned work landing on muscles trained yesterday or
 * today that makes the overlap heavy. Half: an upper day after another upper
 * day puts most of it there (0.6–0.9 on the presets: chest, back, shoulders
 * and arms twice), while the pairs built to follow each other stay far under
 * — pull after push shares a little shoulder work, push after legs nothing
 * (0–0.15).
 */
const HEAVY_OVERLAP = 0.5;

/**
 * The same share for a FULL-BODY day, lower on purpose: it loads both halves
 * in one session, so it wants a rest day before it whenever a real part of it
 * was trained since — a full body after another reads 0.6–0.9 on the presets,
 * after an upper day 0.4. Not after ANY training, though: Progression's
 * legs-and-back day spreads like a full body and follows its push day by
 * design, sharing nothing with it.
 */
const FULL_BODY_OVERLAP = 0.25;

/**
 * Share of a day's work each half of the body needs for the day to read as
 * FULL BODY. Under a third: a full-body session spreads its sets across both
 * halves (the presets' run 30–60 % lower body), while an upper or lower day
 * with an accessory from the other half (calves after presses, a row on leg
 * day) stays under it.
 */
const FULL_BODY_SHARE = 0.3;

/** The planned or logged work of a session as fractional sets per head. */
export const muscleVolume = (
  work: readonly { muscles: ExerciseMuscles | undefined; sets: number }[],
): Map<MuscleHead, number> => {
  const out = new Map<MuscleHead, number>();
  for (const { muscles, sets } of work) {
    if (sets <= 0) continue;
    for (const [head, share] of headShares(muscles)) {
      out.set(head, (out.get(head) ?? 0) + share * sets);
    }
  }
  return out;
};

type ZonedSets = { head: MuscleHead; sets: number; zone: Zone };

const zoned = (volume: MuscleVolume): ZonedSets[] =>
  [...volume].flatMap(([head, sets]) => {
    const zone = ZONE[head];
    return zone && sets > 0 ? [{ head, sets, zone }] : [];
  });

/** Upper, lower, both (full body), or neither (the trunk alone: nothing to warn about). */
export type SessionShape = 'upper' | 'lower' | 'full' | 'none';

export const sessionShape = (volume: MuscleVolume): SessionShape => {
  let upper = 0;
  let lower = 0;
  for (const { sets, zone } of zoned(volume)) {
    if (zone === 'upper') upper += sets;
    else lower += sets;
  }
  const total = upper + lower;
  if (total === 0) return 'none';
  if (upper / total >= FULL_BODY_SHARE && lower / total >= FULL_BODY_SHARE) return 'full';
  return upper >= lower ? 'upper' : 'lower';
};

/** A session finished today (0) or yesterday (1): no rest day since. */
export type RecentSession = { daysAgo: 0 | 1; volume: MuscleVolume };

export type RecoveryWarning = {
  /** `fullBody` when the day about to start is one (its message says why it wants rest). */
  kind: 'fullBody' | 'overlap';
  /** The most recent day that trained a shared muscle: 0 today, 1 yesterday. */
  daysAgo: 0 | 1;
  /** The day's muscles trained since the last rest day, the most planned work first. */
  shared: MuscleHead[];
};

/** Heads trained in the recent sessions, each with the most recent day that trained it. */
const trainedHeads = (recent: readonly RecentSession[]): Map<MuscleHead, 0 | 1> => {
  const total = new Map<MuscleHead, number>();
  const latest = new Map<MuscleHead, 0 | 1>();
  for (const session of recent) {
    for (const { head, sets } of zoned(session.volume)) {
      total.set(head, (total.get(head) ?? 0) + sets);
      const seen = latest.get(head);
      if (seen == null || session.daysAgo < seen) latest.set(head, session.daysAgo);
    }
  }
  return new Map([...latest].filter(([head]) => (total.get(head) ?? 0) >= TRAINED_SETS));
};

/**
 * The warning before starting `day` after the `recent` sessions, or null when
 * the overlap is light: at least `HEAVY_OVERLAP` of a split day's planned work
 * on muscles trained since the last rest day — the same half of the body
 * twice, a split after a full body — or `FULL_BODY_OVERLAP` of a full-body
 * day's.
 */
export const recoveryWarning = (
  day: MuscleVolume,
  recent: readonly RecentSession[],
): RecoveryWarning | null => {
  const trained = trainedHeads(recent);
  const work = zoned(day);
  const total = work.reduce((sum, w) => sum + w.sets, 0);
  if (!trained.size || total === 0) return null;
  const shared = work.filter((w) => trained.has(w.head)).sort((a, b) => b.sets - a.sets);
  const overlap = shared.reduce((sum, w) => sum + w.sets, 0) / total;
  const fullBody = sessionShape(day) === 'full';
  if (overlap < (fullBody ? FULL_BODY_OVERLAP : HEAVY_OVERLAP)) return null;
  return {
    kind: fullBody ? 'fullBody' : 'overlap',
    daysAgo: shared.some((w) => trained.get(w.head) === 0) ? 0 : 1,
    shared: shared.map((w) => w.head),
  };
};

/** How many shared muscles the message names: the ones most of the day rests on. */
const NAMED_MUSCLES = 3;

/** The dialog's message: why it asks, the muscles it is about, and that it is the lifter's call. */
export const recoveryWarningText = (
  warning: RecoveryWarning,
  t: TFunction,
  locale: Locale,
): string =>
  t(warning.kind === 'fullBody' ? 'swapDay.warnFullBody' : 'swapDay.warnOverlap', {
    when: t(warning.daysAgo === 0 ? 'swapDay.today' : 'swapDay.yesterday'),
    // Mid-sentence, so the names lose the capital they carry as labels.
    muscles: warning.shared
      .slice(0, NAMED_MUSCLES)
      .map((head) => t(muscleHeadKey(head)).toLocaleLowerCase(locale))
      .join(', '),
  });
