import { useLiveQuery } from '@/db/useLiveQuery';
import type { EffortMode } from '@/db/schema';

import { effortModeFor } from './effort-mode';
import { activeEnrollmentQuery } from './enroll';

/**
 * How the running program logs effort, for the words of the effort check outside a session: the
 * professional scale with no program.
 */
export const useActiveEffort = (userId: string): EffortMode => {
  const { data } = useLiveQuery(activeEnrollmentQuery(userId), [userId]);
  return effortModeFor(data[0]?.programId, data[0]?.effortMode);
};
