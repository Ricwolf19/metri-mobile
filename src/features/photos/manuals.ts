import type { Manual } from '@/features/manuals/types';

/**
 * Progress photos' manual (`features/manuals`): the timeline of check-ins, from its top bar.
 */
export const PHOTOS_MANUALS = {
  progress: {
    title: 'photos.title',
    what: 'manual.photos.progress.what',
    read: [
      'manual.photos.progress.read1',
      'manual.photos.progress.read2',
      'manual.photos.progress.read3',
      'manual.photos.progress.read4',
    ],
    act: 'manual.photos.progress.act',
    docId: 'how-body-photos#taking-progress-photos',
  },
} as const satisfies Record<string, Manual>;
