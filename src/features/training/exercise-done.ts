import type { SetLog } from '@/db/schema';

import { setVolumeKg } from './load';
import { sessionRecord, type ExerciseRecord } from './records';
import { topSetOf } from './session-report';
import {
  bestStrength,
  comparableGain,
  rateSets,
  trendEstimate,
  type RatedSession,
} from './strength';

/**
 * An exercise's finish card (`ExerciseDoneCard`, owner's call, 2026-12-03):
 * once its plan is settled the session stays on the exercise and shows what
 * it added up to, instead of paging on by itself. Pure: every number here is
 * read from what the session already holds — today's sets, the plan, "Last
 * training" — plus the exercise's history for the record, read once.
 */

/** One mark per set on the card's meter: the plan's rows in order, then each extra set. */
export type DoneMark = 'logged' | 'skipped' | 'open' | 'extra';

export type ExerciseDone = {
  marks: DoneMark[];
  /** Working sets logged today, extra ones included. */
  logged: number;
  /** The plan's sets. */
  planned: number;
  /** The top set (`topSetOf`: the heaviest, a tie to more reps) — the set the summary names. */
  best: SetLog | null;
  /** Unrounded: the card rounds once, in the display unit. */
  volumeKg: number;
  reps: number;
  /**
   * Against "Last training" (the previous session of this exercise, the one
   * the card already shows): the volume and the reps moved, and the estimate's
   * change only between sets that compare (`comparableGain`). Null with no
   * last time. Neutral numbers: no colour, no arrow, never called progress.
   */
  vsLast: { volumeDeltaKg: number; repsDelta: number; e1rmGain: number | null } | null;
  /** The record these sets set (`sessionRecord`: the summary's rule), or null. */
  record: ExerciseRecord | null;
};

/**
 * The card shows once every planned set is settled — logged or skipped —
 * with at least one logged: an exercise skipped outright, or every set of it
 * skipped, has nothing to show and the session moves on as before.
 */
export const isExerciseDone = ({
  planned,
  logged,
  skipped,
  skippedWhole,
}: {
  planned: number;
  logged: number;
  skipped: number;
  skippedWhole: boolean;
}): boolean => !skippedWhole && logged > 0 && logged + skipped >= planned;

const volumeOf = (sets: readonly SetLog[]): number =>
  sets.reduce((sum, s) => sum + setVolumeKg(s), 0);

const repsOf = (sets: readonly SetLog[]): number => sets.reduce((sum, s) => sum + s.reps, 0);

/** The meter: each planned row logged, skipped or still open, then the sets beyond the plan. */
export const doneMarks = (planned: number, logged: number, skipped: ReadonlySet<number>) => {
  const skippedRows = [...skipped].filter((i) => i >= 0 && i < planned).length;
  const onPlan = Math.min(logged, planned - skippedRows);
  const marks: DoneMark[] = [];
  let filled = 0;
  for (let i = 0; i < planned; i++) {
    if (skipped.has(i)) marks.push('skipped');
    else if (filled < onPlan) {
      marks.push('logged');
      filled++;
    } else marks.push('open');
  }
  for (let i = onPlan; i < logged; i++) marks.push('extra');
  return marks;
};

export const exerciseDone = ({
  sets,
  planned,
  skipped,
  previous,
  history,
  loadless,
  session,
}: {
  /** Today's working sets of the exercise, in the order they were logged. */
  sets: readonly SetLog[];
  planned: number;
  /** The plan's rows skipped (0-based ordinals, `PlannedSlot.skippedSets`). */
  skipped: ReadonlySet<number>;
  /** The previous session's working sets of it ("Last training"), or null. */
  previous: readonly SetLog[] | null;
  /** The owner's completed sessions of it before this one (`ratedSessionsOf`), oldest first. */
  history: readonly RatedSession[];
  /** Body weight or a band: no estimate is read (`isLoadless`). */
  loadless: boolean;
  /** This session, which the record reads today's sets as. */
  session: { logId: string; startedAt: number };
}): ExerciseDone => {
  const best = (list: readonly SetLog[]) => bestStrength(rateSets(list), trendEstimate, loadless);
  const before = previous?.length ? previous : null;
  return {
    marks: doneMarks(planned, sets.length, skipped),
    logged: sets.length,
    planned,
    best: topSetOf(sets),
    volumeKg: volumeOf(sets),
    reps: repsOf(sets),
    vsLast:
      before && sets.length
        ? {
            volumeDeltaKg: volumeOf(sets) - volumeOf(before),
            repsDelta: repsOf(sets) - repsOf(before),
            e1rmGain: comparableGain(best(sets), best(before)),
          }
        : null,
    record: sets.length
      ? sessionRecord(
          history,
          {
            logId: session.logId,
            startedAt: session.startedAt,
            finishedAt: session.startedAt,
            sets: rateSets(sets),
          },
          { loadless },
        )
      : null,
  };
};
