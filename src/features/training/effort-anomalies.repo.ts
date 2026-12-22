import { DAY_MS } from '@/lib/date';

import {
  byWeight,
  exerciseAnomalies,
  type EffortAnomaly,
  type FailureRules,
} from './effort-anomalies';
import { ratedSessionsOf } from './strength.repo';

/** How far back a session's effort check reads: long enough for any run to show. */
const SESSION_LOOKBACK_DAYS = 112;

/**
 * The effort check of one finished session (`effort-anomalies.ts`): each of
 * its exercises' history up to and including it (16 weeks back, the owner's
 * completed sessions), and only the patterns that reach this session — what
 * today's ratings say, read the same whether the summary is open right after
 * the finish or a month later. Owner-scoped.
 */
export const sessionAnomalies = (
  userId: string,
  log: { id: string; startedAt: Date },
  exerciseIds: readonly string[],
  rules: FailureRules,
): EffortAnomaly[] => {
  const since = new Date(log.startedAt.getTime() - SESSION_LOOKBACK_DAYS * DAY_MS);
  const at = log.startedAt.getTime();
  return [...new Set(exerciseIds)]
    .flatMap((exerciseId) => {
      const history = ratedSessionsOf(userId, exerciseId, { since }).filter(
        (s) => s.startedAt <= at,
      );
      if (!history.some((s) => s.logId === log.id)) return [];
      return exerciseAnomalies(exerciseId, history, rules).filter(
        (a) => a.sessions[a.sessions.length - 1].logId === log.id,
      );
    })
    .sort(byWeight);
};
