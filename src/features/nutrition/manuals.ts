import type { Manual } from '@/features/manuals/types';

/** The Nutrition tab's manuals, one per section that takes reading (`ManualButton`). */
export const NUTRITION_MANUALS = {
  today: {
    title: 'diary.today',
    what: 'manual.nutrition.today.what',
    how: 'manual.nutrition.today.how',
    read: [
      'manual.nutrition.today.read1',
      'manual.nutrition.today.read2',
      'manual.nutrition.today.read3',
      'manual.nutrition.today.read4',
    ],
    act: 'manual.nutrition.today.act',
    docId: 'tracking-food',
  },
  phase: {
    title: 'nutrition.phaseSection',
    what: 'manual.nutrition.phase.what',
    how: 'manual.nutrition.phase.how',
    read: [
      'manual.nutrition.phase.read1',
      'manual.nutrition.phase.read2',
      'manual.nutrition.phase.read3',
      'manual.nutrition.phase.read4',
    ],
    act: 'manual.nutrition.phase.act',
    docId: 'choosing-your-phase',
  },
  reports: {
    title: 'reports.title',
    what: 'manual.nutrition.reports.what',
    how: 'manual.nutrition.reports.how',
    read: [
      'manual.nutrition.reports.read1',
      'manual.nutrition.reports.read2',
      'manual.nutrition.reports.read3',
      'manual.nutrition.reports.read4',
    ],
    act: 'manual.nutrition.reports.act',
    docId: 'body-and-nutrition',
  },
} as const satisfies Record<string, Manual>;
