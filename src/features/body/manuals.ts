import type { Manual } from '@/features/manuals/types';

/**
 * The body log's manuals (`features/manuals`): the check-in's tape, beside its section title.
 */
export const BODY_MANUALS = {
  checkin: {
    title: 'body.tape',
    what: 'manual.body.checkin.what',
    read: ['manual.body.checkin.read1', 'manual.body.checkin.read2', 'manual.body.checkin.read3'],
    act: 'manual.body.checkin.act',
    docId: 'how-body-photos#the-check-in-and-its-eight-sites',
  },
} as const satisfies Record<string, Manual>;
