import { and, eq, inArray } from 'drizzle-orm';

import { db } from '@/db/client';
import { setLogs, type WorkoutLog } from '@/db/schema';
import { DAY_MS } from '@/lib/date';

import type { MuscleIndex } from './muscle-load';
import { SUGGESTION_LOOKBACK_DAYS, type SuggestionHistory } from './set-suggestion';
import { exerciseHistoryQuery, groupSessions, newestSessionSetQuery } from './stats.repo';
import { priorSharedSets, rateSessions, type RatedSession } from './strength';

/** `a` came before `b`: by start, then by id (equal starts arrive from a sync or an import). */
const earlier = (a: { startedAt: number; logId: string }, b: { startedAt: number; id: string }) =>
  a.startedAt < b.startedAt || (a.startedAt === b.startedAt && a.logId < b.id);

/**
 * One exercise's history, rated, oldest first by start then id: the owner's
 * COMPLETED sessions with a working set of it (a reopened session is in
 * progress, so it is in nobody's history until it is finished again).
 * `before` keeps the sessions ahead of one (a summary read later keeps its
 * records), `since` the ones started from a date. Records, progress and the
 * exercise page read the same rating through here.
 */
export const ratedSessionsOf = (
  userId: string,
  exerciseId: string,
  opts: { before?: Pick<WorkoutLog, 'id' | 'startedAt'>; since?: Date } = {},
): RatedSession[] => {
  const before = opts.before
    ? { startedAt: opts.before.startedAt.getTime(), id: opts.before.id }
    : null;
  const since = opts.since?.getTime() ?? null;
  return rateSessions(groupSessions(exerciseHistoryQuery(userId, exerciseId).all())).filter(
    (s) => (!before || earlier(s, before)) && (since == null || s.startedAt >= since),
  );
};

/**
 * What the set suggestion reads for one exercise of a session started at
 * `before`: the sessions of the lookback, NEWEST first, each with the work
 * done on the same muscles before the exercise began (`prior`, against the
 * caller's `muscles` index: the workout screen reads one per session), and the
 * newest session ever with its first set for "Last time …" once that is all
 * there is. Reads only the lookback (bounded in SQL), ONE row for the newest
 * session when the lookback holds none, and the working sets of the
 * lookback's logs (any exercise) for each session's position. Free sessions
 * stay out (`planOnly`).
 */
export const suggestionHistory = (
  userId: string,
  exerciseId: string,
  before: Date,
  muscles: MuscleIndex,
): SuggestionHistory => {
  const from = new Date(before.getTime() - SUGGESTION_LOOKBACK_DAYS * DAY_MS);
  const recent = rateSessions(
    groupSessions(exerciseHistoryQuery(userId, exerciseId, { from, before, planOnly: true }).all()),
  ).reverse();
  const newest =
    recent[0] ??
    rateSessions(groupSessions(newestSessionSetQuery(userId, exerciseId, before, true).all()))[0];
  const logIds = recent.map((s) => s.logId);
  const position = logIds.length
    ? db
        .select({
          logId: setLogs.workoutLogId,
          exerciseId: setLogs.exerciseId,
          at: setLogs.createdAt,
        })
        .from(setLogs)
        .where(and(inArray(setLogs.workoutLogId, logIds), eq(setLogs.isWarmup, false)))
        .all()
    : [];
  return {
    sessions: recent.map((s) => ({
      ...s,
      prior: priorSharedSets(
        position
          .filter((p) => p.logId === s.logId)
          .map((p) => ({ exerciseId: p.exerciseId, at: p.at.getTime() })),
        exerciseId,
        muscles,
      ),
    })),
    lastEver: newest?.sets[0] ? { at: newest.finishedAt, set: newest.sets[0] } : null,
  };
};
