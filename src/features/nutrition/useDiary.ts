import { useMemo } from 'react';

import { useLiveQuery } from '@/db/useLiveQuery';
import { activeGoalQuery } from '@/features/body/body-goals.repo';
import { addDays } from '@/features/body/weekly';

import { marksByDate } from './day-marks';
import { dayMarksQuery, marksBetweenQuery } from './day-marks.repo';
import { byMeal, sumTotals } from './diary';
import { dayEntriesQuery, entriesBetweenQuery } from './food-log.repo';
import { groupEntries } from './food-merge';
import { weekReport, type Targets } from './reports';
import { dayWaterQuery } from './water.repo';

/**
 * One day of the diary: its entries, by meal as the diary lists them — rows of the same food in
 * the same unit read as one (`groupEntries`) — and their totals.
 */
export const useDiary = (userId: string, date: string) => {
  const { data: entries } = useLiveQuery(dayEntriesQuery(userId, date), [userId, date]);
  return useMemo(
    () => ({ entries, meals: byMeal(groupEntries(entries)), totals: sumTotals(entries) }),
    [entries],
  );
};

/**
 * The running phase's daily targets — calories and macros — live, or null while no phase runs:
 * what a food's share is measured against, the day's totals are read against and a day plan is
 * fitted to (`fitPlan`). The same object while the goal row is. Deps: the user resolves after
 * mount (`useLiveQuery`'s rule).
 */
export const usePhaseTargets = (userId: string): Targets | null => {
  const { data } = useLiveQuery(activeGoalQuery(userId), [userId]);
  const goal = data[0];
  return useMemo(
    () =>
      goal
        ? { kcal: goal.targetKcal, proteinG: goal.proteinG, carbsG: goal.carbsG, fatG: goal.fatG }
        : null,
    [goal],
  );
};

/** The report of the week starting `start` (a Monday, `weekStartOf`), its days after `today`
 * left out (planned, not eaten) and the lifter's day marks read in (`day-marks.ts`). */
export const useWeekReport = (userId: string, start: string, today: string) => {
  const end = addDays(start, 6);
  const { data } = useLiveQuery(entriesBetweenQuery(userId, start, end), [userId, start, end]);
  const { data: marked } = useLiveQuery(marksBetweenQuery(userId, start, end), [
    userId,
    start,
    end,
  ]);
  return useMemo(
    () => weekReport(data, start, today, marksByDate(marked)),
    [data, start, today, marked],
  );
};

/**
 * One day's marks, live (`day-marks.ts`): its food's and its water's, either absent. Deps are
 * load-bearing: the user resolves after mount and the day is stepped.
 */
export const useDayMarks = (userId: string, date: string) => {
  const { data } = useLiveQuery(dayMarksQuery(userId, date), [userId, date]);
  return useMemo(() => marksByDate(data).get(date) ?? {}, [data, date]);
};

/**
 * A day's food and water as read elsewhere (the calendar's day sheet), with its marks. Deps are
 * load-bearing: a sheet mounts closed and is reopened for many dates.
 */
export const useDayFood = (userId: string, date: string) => {
  const { data: rows } = useLiveQuery(dayEntriesQuery(userId, date), [userId, date]);
  const { data: drinks } = useLiveQuery(dayWaterQuery(userId, date), [userId, date]);
  // As the diary lists them: the same food in the same unit is one entry.
  const entries = useMemo(() => groupEntries(rows), [rows]);
  const marks = useDayMarks(userId, date);
  return {
    entries,
    drinks,
    marks,
    any: entries.length > 0 || drinks.length > 0 || marks.food != null || marks.water != null,
  };
};
