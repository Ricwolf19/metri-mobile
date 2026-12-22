import type { ComponentType } from 'react';

import { AnalyticsSection } from './components/AnalyticsSection';
import { BodySection } from './components/BodySection';
import { CalendarSection } from './components/CalendarSection';
import { ExerciseTrendsSection } from './components/ExerciseTrendsSection';
import { HealthSection } from './components/HealthSection';
import { MetricsDataSection } from './components/MetricsDataCard';
import {
  AnalyticsSkeleton,
  BodySkeleton,
  CalendarSkeleton,
  DataSkeleton,
  HealthSkeleton,
  TrendsSkeleton,
} from './components/SectionSkeletons';

/** `Skeleton`: the section's shape until it mounts, the first time it is seen on this phone. */
export type MetricsSection = { id: string; Component: ComponentType; Skeleton: ComponentType };

/**
 * The Metrics tab, top to bottom: the screen renders this list and owns no
 * content. The order is fixed (owner's call, 2026-12-01: a simpler tab that
 * reads the same on every phone): the calendar first, with the way into the
 * timeline under it (owner's call, 2026-12-03: moved from Home), where the work
 * landed (the body map, with this week's sets per muscle right under it), what
 * each lift did, the body (the weigh-in and the check-in at its head), and the
 * phone's activity and sleep, and the lifter's whole timeline out as a file LAST, as every
 * tab's data row is (owner's request, 2026-12-21). An id is a React key and the
 * name its `Deferred` remembers the section's height by (`metrics.<id>`).
 */
export const METRICS_SECTIONS: readonly MetricsSection[] = [
  { id: 'calendar', Component: CalendarSection, Skeleton: CalendarSkeleton },
  { id: 'analytics', Component: AnalyticsSection, Skeleton: AnalyticsSkeleton },
  { id: 'exerciseTrends', Component: ExerciseTrendsSection, Skeleton: TrendsSkeleton },
  { id: 'body', Component: BodySection, Skeleton: BodySkeleton },
  { id: 'health', Component: HealthSection, Skeleton: HealthSkeleton },
  { id: 'data', Component: MetricsDataSection, Skeleton: DataSkeleton },
];
