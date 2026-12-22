import type { Manual } from '@/features/manuals/types';

/**
 * The highlights' manual (`features/manuals`): a month or a year on one page, from its top bar.
 */
export const HIGHLIGHTS_MANUALS = {
  highlights: {
    title: 'highlights.title',
    what: 'manual.highlights.highlights.what',
    read: [
      'manual.highlights.highlights.read1',
      'manual.highlights.highlights.read2',
      'manual.highlights.highlights.read3',
    ],
    act: 'manual.highlights.highlights.act',
    docId: 'how-metrics-reports#your-highlights',
  },
} as const satisfies Record<string, Manual>;
