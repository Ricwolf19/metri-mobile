import { useMemo } from 'react';

import { useLiveQuery } from '@/db/useLiveQuery';
import { activeGoalQuery } from '@/features/body/body-goals.repo';
import { addDays } from '@/features/body/weekly';
import {
  daysToFill,
  DIARY_RECENT_DAYS,
  marksByDate,
  type DayToFill,
} from '@/features/nutrition/day-marks';
import { marksBetweenQuery, waterDaysQuery } from '@/features/nutrition/day-marks.repo';
import { loggedDaysQuery } from '@/features/nutrition/streak.repo';

/**
 * The recent days whose food or water still wants filling in (`daysToFill`), live: a food or a
 * drink logged anywhere, or a mark, takes its day off at once. It reads the last
 * `DIARY_RECENT_DAYS`, which tell whether the lifter keeps each kind at all. Deps are
 * load-bearing: the user resolves after mount and the day turns over.
 */
export const useDiaryGaps = (userId: string, today: string, hour: number): DayToFill[] => {
  const from = addDays(today, -DIARY_RECENT_DAYS);
  const { data: food } = useLiveQuery(loggedDaysQuery(userId, from, today), [userId, from, today]);
  const { data: water } = useLiveQuery(waterDaysQuery(userId, from, today), [userId, from, today]);
  const { data: marked } = useLiveQuery(marksBetweenQuery(userId, from, today), [
    userId,
    from,
    today,
  ]);
  const { data: goals } = useLiveQuery(activeGoalQuery(userId), [userId]);
  const phaseStart = goals[0]?.startDate ?? null;
  return useMemo(
    () =>
      daysToFill(
        {
          foodDays: food.map((d) => d.date),
          waterDays: water.map((d) => d.date),
          marks: marksByDate(marked),
          phaseStart,
        },
        today,
        hour,
      ),
    [food, water, marked, phaseStart, today, hour],
  );
};
