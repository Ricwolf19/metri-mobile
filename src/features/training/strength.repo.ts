import type { WorkoutLog } from '@/db/schema';

import { exerciseHistoryQuery, groupSessions } from './stats.repo';
import { rateSessions, type RatedSession } from './strength';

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
