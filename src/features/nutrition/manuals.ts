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
    docId: 'how-food-diary#calories-and-macros-against-your-targets',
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
    docId: 'how-body-photos#your-goal-and-phase',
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
    docId: 'how-metrics-reports#the-nutrition-reports',
  },
  logger: {
    title: 'diary.addTitle',
    what: 'manual.nutrition.logger.what',
    read: [
      'manual.nutrition.logger.read1',
      'manual.nutrition.logger.read2',
      'manual.nutrition.logger.read3',
      'manual.nutrition.logger.read4',
    ],
    act: 'manual.nutrition.logger.act',
    docId: 'how-logging-food#searching-and-where-results-come-from',
  },
} as const satisfies Record<string, Manual>;
