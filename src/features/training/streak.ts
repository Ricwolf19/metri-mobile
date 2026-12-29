import type { TrainingDayStatus } from '@/db/schema';

import { dateFromKey, localDateKey, weekdayOf } from './dates';

/** Consecutive trained days ending `today` (@see docs/training.md "Programs and adherence").
 * Today may be blank without breaking yesterday's carry. */
export const streakFromEntries = (
  byDate: Map<string, TrainingDayStatus>,
  plannedWeekdays: number[] | null,
  today: string,
): number => {
  const cursor = dateFromKey(today);
  let streak = 0;
  let first = true;

  for (let i = 0; i < 400; i++) {
    const status = byDate.get(localDateKey(cursor));
    const planned = plannedWeekdays ? plannedWeekdays.includes(weekdayOf(cursor)) : true;
    if (status === 'trained') streak++;
    else if (status === 'rest' || status === 'active' || (status === undefined && !planned)) {
      /* neutral — keep walking back: a rest day or another activity neither counts nor breaks */
    } else if (!(first && status === undefined)) {
      // A missed (skipped) day or an unlogged planned day ends the streak.
      break;
    }
    first = false;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
};
