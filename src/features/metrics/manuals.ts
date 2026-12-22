import type { Manual } from '@/features/manuals/types';

/** The Metrics tab's manuals, one per section that takes reading (`ManualButton`). */
export const METRICS_MANUALS = {
  bodyMap: {
    title: 'stats.bodyMap',
    what: 'manual.metrics.bodyMap.what',
    how: 'manual.metrics.bodyMap.how',
    read: [
      { term: 'manual.metrics.bodyMap.read1Term', text: 'manual.metrics.bodyMap.read1' },
      { term: 'manual.metrics.bodyMap.read2Term', text: 'manual.metrics.bodyMap.read2' },
      { term: 'manual.metrics.bodyMap.read3Term', text: 'manual.metrics.bodyMap.read3' },
      'manual.metrics.bodyMap.read4',
    ],
    act: 'manual.metrics.bodyMap.act',
    docId: 'how-metrics-reports#the-body-map-and-the-week-s-sets',
  },
  weekSets: {
    title: 'metrics.weekSets',
    what: 'manual.metrics.weekSets.what',
    how: 'manual.metrics.weekSets.how',
    read: [
      'manual.metrics.weekSets.read1',
      { term: 'manual.metrics.weekSets.read2Term', text: 'manual.metrics.weekSets.read2' },
      { term: 'manual.metrics.weekSets.read3Term', text: 'manual.metrics.weekSets.read3' },
      { term: 'manual.metrics.weekSets.read4Term', text: 'manual.metrics.weekSets.read4' },
    ],
    act: 'manual.metrics.weekSets.act',
    docId: 'how-metrics-reports#the-body-map-and-the-week-s-sets',
  },
  trends: {
    title: 'metrics.trends',
    what: 'manual.metrics.trends.what',
    how: 'manual.metrics.trends.how',
    read: [
      'manual.metrics.trends.read1',
      'manual.metrics.trends.read2',
      'manual.metrics.trends.read3',
    ],
    act: 'manual.metrics.trends.act',
    docId: 'how-metrics-reports#exercise-trends-and-the-effort-check',
  },
  body: {
    title: 'metrics.sectionBody',
    what: 'manual.metrics.body.what',
    how: 'manual.metrics.body.how',
    read: [
      'manual.metrics.body.read1',
      'manual.metrics.body.read2',
      'manual.metrics.body.read3',
      'manual.metrics.body.read4',
    ],
    act: 'manual.metrics.body.act',
    docId: 'how-body-photos#weighing-in',
  },
  health: {
    title: 'metrics.sectionHealth',
    what: 'manual.metrics.health.what',
    how: 'manual.metrics.health.how',
    read: [
      'manual.metrics.health.read1',
      'manual.metrics.health.read2',
      'manual.metrics.health.read3',
    ],
    act: 'manual.metrics.health.act',
    docId: 'cardio-and-neat',
  },
} as const satisfies Record<string, Manual>;
