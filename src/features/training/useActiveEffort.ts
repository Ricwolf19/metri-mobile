import { useLiveQuery } from '@/db/useLiveQuery';
import type { EffortMode } from '@/db/schema';

import { effortModeFor } from './effort-mode';
import { activeEnrollmentQuery } from './enroll';
import { isBeginnerPreset } from './programs';

/**
 * How the running program reads effort, for the effort check outside a
 * session: its mode (the words a finding writes an effort in) and whether it
 * sends every set to failure on purpose (the beginner presets), which is then
 * never a finding. With no program: the professional scale, nothing by design.
 */
export const useActiveEffort = (userId: string): { mode: EffortMode; failureByDesign: boolean } => {
  const { data } = useLiveQuery(activeEnrollmentQuery(userId), [userId]);
  const enrollment = data[0] ?? null;
  return {
    mode: effortModeFor(enrollment?.programId, enrollment?.effortMode),
    failureByDesign: isBeginnerPreset(enrollment?.programId),
  };
};
