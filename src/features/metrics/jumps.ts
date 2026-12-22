import type { JumpItem } from '@/components/ui/section-jump';

/**
 * The Metrics tab's jump row, in page order (`METRICS_SECTIONS`): each id is
 * the `anchor` of its section's heading. The week's sets get a stop of their
 * own though they live in the body map's section: they are read on their own.
 */
export const METRICS_JUMPS: readonly JumpItem[] = [
  { id: 'calendar', label: 'home.calendar' },
  { id: 'bodyMap', label: 'stats.bodyMap' },
  { id: 'weekSets', label: 'jump.weekSets' },
  { id: 'trends', label: 'metrics.trends' },
  { id: 'body', label: 'metrics.sectionBody' },
  { id: 'health', label: 'metrics.sectionHealth' },
  { id: 'metricsData', label: 'jump.metricsData' },
];
