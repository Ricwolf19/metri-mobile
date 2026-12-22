import type { Manual } from '@/features/manuals/types';

/**
 * Home's manual (`features/manuals`): Next training, the section that takes reading there.
 */
export const HOME_MANUALS = {
  training: {
    title: 'home.training',
    what: 'manual.home.training.what',
    read: [
      'manual.home.training.read1',
      'manual.home.training.read2',
      'manual.home.training.read3',
      'manual.home.training.read4',
    ],
    act: 'manual.home.training.act',
    docId: 'app-guide#home',
  },
} as const satisfies Record<string, Manual>;
