import { describe, expect, it, jest } from '@jest/globals';

import { METRICS_JUMPS } from './jumps';
import { METRICS_SECTIONS } from './sections';

// The order is the registry's; each section is tested on its own.
jest.mock('./components/AnalyticsSection', () => ({ AnalyticsSection: () => null }));
jest.mock('./components/BodySection', () => ({ BodySection: () => null }));
jest.mock('./components/CalendarSection', () => ({ CalendarSection: () => null }));
jest.mock('./components/ExerciseTrendsSection', () => ({ ExerciseTrendsSection: () => null }));
jest.mock('./components/HealthSection', () => ({ HealthSection: () => null }));
jest.mock('./components/MetricsDataCard', () => ({ MetricsDataSection: () => null }));

describe('the Metrics tab', () => {
  // Owner's call, 2026-12-03: the calendar moved from Home to the top of Metrics.
  it('opens on the calendar, then the body map, the trends, the body, activity and the data row', () => {
    expect(METRICS_SECTIONS.map((s) => s.id)).toEqual([
      'calendar',
      'analytics',
      'exerciseTrends',
      'body',
      'health',
      // Owner's request, 2026-12-21: the tab ends on its data row, as Train and Nutrition do.
      'data',
    ]);
  });

  it('jumps to the calendar first, in page order', () => {
    expect(METRICS_JUMPS.map((j) => j.id)).toEqual([
      'calendar',
      'bodyMap',
      'weekSets',
      'trends',
      'body',
      'health',
      'metricsData',
    ]);
  });
});
