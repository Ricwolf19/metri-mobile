import type { Routine, SetGroup } from '@/db/schema';
import type { TFunction } from '@/i18n';

import { groupIntensity, repsRange, routineDisplayName, weekPlanText } from './labels';

/**
 * The week objective: one neutral line under "Last training" when a slot's
 * prescription differs from last week's — "This week RIR 2-3 (last week RIR
 * 3-4)". It compares the PLAN only, so it can never claim the lifter did
 * better or worse, and it never says what to do with the weight. Pure.
 */

/** Last week's prescription for the slot (`previousWeekPlan`), and its phase when it is another one. */
export type PreviousWeek = {
  groups: SetGroup[];
  otherPhase: Pick<Routine, 'name' | 'orderIndex'> | null;
};

/** What changed, as the line words it: one aspect of a single group, or the whole plans. */
type ObjectiveDiff =
  | { kind: 'effort' | 'reps' | 'sets' | 'repsEffort'; now: SetGroup; then: SetGroup }
  | { kind: 'plan'; now: SetGroup[]; then: SetGroup[] };

export type WeekObjective = {
  diff: ObjectiveDiff;
  otherPhase: PreviousWeek['otherPhase'];
};

const sameEffort = (a: SetGroup, b: SetGroup): boolean =>
  !!a.toFailure === !!b.toFailure &&
  (a.rirMin ?? null) === (b.rirMin ?? null) &&
  (a.rirMax ?? null) === (b.rirMax ?? null) &&
  (a.rpe ?? null) === (b.rpe ?? null) &&
  (a.percent1Rm ?? null) === (b.percent1Rm ?? null);

const sameReps = (a: SetGroup, b: SetGroup): boolean =>
  a.reps === b.reps && (a.repsMax ?? null) === (b.repsMax ?? null);

/** The group names an effort (what `groupIntensity` writes): failure, RIR, RPE or %1RM. */
const namesEffort = (g: SetGroup): boolean =>
  !!g.toFailure || g.rirMin != null || g.rirMax != null || g.rpe != null || g.percent1Rm != null;

const diffOf = (now: SetGroup[], then: SetGroup[]): ObjectiveDiff => {
  if (now.length === 1 && then.length === 1) {
    const [a] = now;
    const [b] = then;
    const sets = a.sets === b.sets;
    const reps = sameReps(a, b);
    const effort = sameEffort(a, b);
    // An effort only on one side has nothing to set beside the other: the whole plans then.
    const named = namesEffort(a) && namesEffort(b);
    if (sets && reps && !effort && named) return { kind: 'effort', now: a, then: b };
    if (sets && !reps && effort) return { kind: 'reps', now: a, then: b };
    if (!sets && reps && effort) return { kind: 'sets', now: a, then: b };
    if (sets && !reps && !effort && named) return { kind: 'repsEffort', now: a, then: b };
  }
  return { kind: 'plan', now, then };
};

/**
 * The line for a slot this week, or null when there is no last week to read
 * or nothing changed on sets, reps and effort (a rest change is no objective).
 */
export const weekObjective = (input: {
  now: SetGroup[];
  last: PreviousWeek | null;
}): WeekObjective | null => {
  const { now, last } = input;
  if (!last || !now.length || !last.groups.length) return null;
  const then = last.groups;
  const unchanged =
    now.length === then.length &&
    now.every((g, i) => g.sets === then[i].sets && sameReps(g, then[i]) && sameEffort(g, then[i]));
  if (unchanged) return null;
  return { diff: diffOf(now, then), otherPhase: last.otherPhase };
};

const sideTexts = (diff: ObjectiveDiff, t: TFunction): [string, string] => {
  const reps = (g: SetGroup) => t('training.target', { reps: repsRange(g) });
  const repsEffort = (g: SetGroup) =>
    t('training.targetEffort', { reps: repsRange(g), effort: groupIntensity(g, t) });
  switch (diff.kind) {
    case 'effort':
      return [groupIntensity(diff.now, t), groupIntensity(diff.then, t)];
    case 'reps':
      return [reps(diff.now), reps(diff.then)];
    case 'sets':
      return [
        t('stats.setsCount', { n: diff.now.sets }),
        t('stats.setsCount', { n: diff.then.sets }),
      ];
    case 'repsEffort':
      return [repsEffort(diff.now), repsEffort(diff.then)];
    case 'plan':
      return [weekPlanText(diff.now, t), weekPlanText(diff.then, t)];
  }
};

/** "This week RIR 2-3 (last week RIR 3-4)". */
export const objectiveText = (objective: WeekObjective, t: TFunction): string => {
  const [now, then] = sideTexts(objective.diff, t);
  return objective.otherPhase
    ? t('objective.diffPhase', { now, then, phase: routineDisplayName(objective.otherPhase, t) })
    : t('objective.diff', { now, then });
};
