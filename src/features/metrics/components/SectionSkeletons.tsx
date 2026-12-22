import { Skeleton, SectionSkeleton, SkeletonCard, SkeletonEntryRow } from '@/components/ui';

/*
 * Each Metrics section's first paint before it has ever been measured on this phone (after
 * that, `Deferred` holds its last real height): the section's heading, then its blocks at
 * their rough sizes, so the stacked skeletons read as the sections they stand for. The
 * screen puts the room between sections (`mt-9`) around each, as it does around the real one.
 */

/** The heading, the week strip, then the timeline's and the highlights' rows. */
export const CalendarSkeleton = () => (
  <SectionSkeleton className="mt-0">
    <Skeleton style={{ height: 76 }} className="rounded-card" />
    <SkeletonCard rows={1} />
    <SkeletonCard rows={1} />
  </SectionSkeleton>
);

/** The body map's card (the views, their hint, the windows, the map) and the week's sets. */
export const AnalyticsSkeleton = () => (
  <SectionSkeleton className="mt-0">
    <SkeletonCard chart={460} lines={2} />
    <SkeletonCard rows={4} />
  </SectionSkeleton>
);

export const TrendsSkeleton = () => (
  <SectionSkeleton className="mt-0">
    <SkeletonCard rows={4} />
  </SectionSkeleton>
);

/** The weigh-in's stats over the trend chart. */
export const BodySkeleton = () => (
  <SectionSkeleton className="mt-0">
    <SkeletonCard stats={3} chart={180} />
  </SectionSkeleton>
);

/** The phone's numbers, then the note on what it does not read. */
export const HealthSkeleton = () => (
  <SectionSkeleton className="mt-0">
    <SkeletonCard stats={3} lines={2} />
  </SectionSkeleton>
);

/** The data row alone: it carries no heading. */
export const DataSkeleton = () => <SkeletonEntryRow />;
