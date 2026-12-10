import { useMemo } from 'react';

import { useLiveQuery } from '@/db/useLiveQuery';

import { activeInjuriesQuery, customExerciseRegionsQuery } from './injuries.repo';
import { makeLockIndex, type LockIndex } from './locks';

/**
 * The lifter's locks, live: a problem recorded or resolved, or a custom
 * exercise's muscles edited, re-marks every exercise on screen. Deps are the
 * user (load-bearing: a screen mounted before auth resolves re-binds).
 */
export const useInjuryLocks = (userId: string): LockIndex => {
  const { data: active } = useLiveQuery(activeInjuriesQuery(userId), [userId]);
  const { data: customs } = useLiveQuery(customExerciseRegionsQuery(userId), [userId]);
  return useMemo(() => makeLockIndex(active, customs), [active, customs]);
};
