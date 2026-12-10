import { useMemo, useState } from 'react';

import { useLiveQuery } from '@/db/useLiveQuery';
import { goalsQuery } from '@/features/body/body-goals.repo';
import { measurementsQuery } from '@/features/body/body-measurements.repo';
import { bodyMetricsQuery } from '@/features/body/body-metrics.repo';
import { addDays } from '@/features/body/weekly';
import { marksBetweenQuery } from '@/features/nutrition/day-marks.repo';
import { dateFromKey } from '@/features/training/dates';
import {
  timelineInjuriesQuery,
  timelineInjuryUpdatesQuery,
} from '@/features/training/injuries/injuries.repo';
import { useI18n } from '@/i18n';
import { useTodayKey } from '@/lib/useTodayKey';

import { buildTimeline, type TimelineEvent } from './events';
import {
  checkinMediaSinceQuery,
  checkinsSinceQuery,
  enrollmentsQuery,
  firstRecordedDay,
  foodDaysQuery,
  sessionRecordsFor,
  tapeBeforeQuery,
  timelineSessionsQuery,
} from './timeline.repo';

/** One page of history: the window opens on this many days and grows by as many per "Load earlier". */
const TIMELINE_PAGE_DAYS = 60;

/** A weigh-in's average reaches a week back, and its change a week further. */
const WEIGH_IN_LOOKBACK_DAYS = 13;

export type Timeline = {
  events: TimelineEvent[];
  /** The window's first day, 'YYYY-MM-DD'. */
  from: string;
  /** Anything recorded before the window: "Load earlier" has something to load. */
  hasEarlier: boolean;
  /** Nothing recorded at all, ever. */
  empty: boolean;
  loadEarlier: () => void;
};

/**
 * Everything metri recorded for the lifter in a window that opens on the last
 * `TIMELINE_PAGE_DAYS` days and grows a page at a time — the history is paged,
 * never read whole. Every read is live and bound to the user and the window
 * (deps are load-bearing: the user resolves after mount, and the window moves).
 */
export const useTimeline = (userId: string): Timeline => {
  const { locale } = useI18n();
  const today = useTodayKey();
  const [pages, setPages] = useState(1);
  const from = addDays(today, -(TIMELINE_PAGE_DAYS * pages - 1));
  const fromMs = dateFromKey(from).getTime();
  const weighInsFrom = addDays(from, -WEIGH_IN_LOOKBACK_DAYS);

  const { data: sessions } = useLiveQuery(timelineSessionsQuery(userId, new Date(fromMs)), [
    userId,
    fromMs,
  ]);
  const { data: weighIns } = useLiveQuery(bodyMetricsQuery(userId, weighInsFrom), [
    userId,
    weighInsFrom,
  ]);
  const { data: tape } = useLiveQuery(measurementsQuery(userId, from), [userId, from]);
  const { data: tapeBefore } = useLiveQuery(tapeBeforeQuery(userId, from), [userId, from]);
  const { data: checkins } = useLiveQuery(checkinsSinceQuery(userId, from), [userId, from]);
  const { data: media } = useLiveQuery(checkinMediaSinceQuery(userId, from), [userId, from]);
  const { data: food } = useLiveQuery(foodDaysQuery(userId, from), [userId, from]);
  const { data: marks } = useLiveQuery(marksBetweenQuery(userId, from, today), [
    userId,
    from,
    today,
  ]);
  const { data: goals } = useLiveQuery(goalsQuery(userId), [userId]);
  const { data: programs } = useLiveQuery(enrollmentsQuery(userId), [userId]);
  const { data: injuries } = useLiveQuery(timelineInjuriesQuery(userId, from), [userId, from]);
  const { data: injuryUpdates } = useLiveQuery(timelineInjuryUpdatesQuery(userId, from), [
    userId,
    from,
  ]);

  // Records read each exercise's whole history: only when the window's sessions change (a new
  // array whenever one is finished, reopened or deleted).
  const records = useMemo(
    () =>
      sessionRecordsFor(
        userId,
        sessions.map((s) => s.id),
        locale,
      ),
    [userId, sessions, locale],
  );
  // Read once per lifter: it only decides whether there is anything to page back to.
  const first = useMemo(() => (userId ? firstRecordedDay(userId) : null), [userId]);

  const events = useMemo(
    () =>
      buildTimeline({
        from,
        today,
        sessions,
        records,
        weighIns,
        tape,
        tapeBefore,
        checkins,
        media,
        food,
        marks,
        goals,
        programs,
        injuries,
        injuryUpdates,
      }),
    [
      from,
      today,
      sessions,
      records,
      weighIns,
      tape,
      tapeBefore,
      checkins,
      media,
      food,
      marks,
      goals,
      programs,
      injuries,
      injuryUpdates,
    ],
  );

  return {
    events,
    from,
    hasEarlier: first != null && first < from,
    empty: first == null && events.length === 0,
    loadEarlier: () => setPages((n) => n + 1),
  };
};
