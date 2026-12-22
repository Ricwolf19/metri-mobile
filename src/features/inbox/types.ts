import type { MuscleHead } from '@/features/training/muscles';

/**
 * What the inbox holds: a note metri wrote from the lifter's own data. Every
 * field is plain data, so the computed list can be cached on the device as it
 * is (`store.ts`) and its words written at render in the app's language
 * (`copy.ts`). The kind and the destination follow from the rule
 * (`RULE_META`), never stored, so a cached note can never point somewhere a
 * newer build no longer goes.
 */

/**
 * Where a note's or a first step's tap leads: one of the app's tabs or screens,
 * or a page on metrifitness.com.
 */
export type InboxTarget =
  | 'train'
  | 'metrics'
  | 'nutrition'
  | 'checkin'
  | 'profile'
  | 'goal'
  | 'food'
  | 'progress'
  | 'roadmap'
  | 'quiz'
  | 'highlights';

/** `insight`: read from the data. `reminder`: something to do. `news`: something to know about. */
export type InboxKind = 'insight' | 'reminder' | 'news';

type Base = {
  /**
   * Stable across re-computation: the rule, and the week's Monday for a weekly
   * rule (`volume-high:2026-11-30`), so a note keeps its read state all week and
   * a rule speaks at most once a week.
   */
  id: string;
  /** 'YYYY-MM-DD' the note first appeared (`withFirstDates` keeps it). */
  date: string;
};

export type InboxMessage = Base &
  (
    | {
        rule: 'not-training';
        /**
         * Whole days without training: since the newest of the last finished
         * session, the lifter's own last calendar mark and the program's start.
         */
        days: number;
        /** Today is a planned training day; else yesterday was. */
        plannedToday: boolean;
      }
    | {
        rule: 'volume-high';
        /** Past the weekly target AND the plan's own sets this week, most sets first. */
        muscles: MuscleHead[];
        /** The first muscle's sets since Monday. */
        topSets: number;
      }
    | {
        rule: 'volume-none';
        /** Muscles the plan trains that got no working set in the window. */
        muscles: MuscleHead[];
        days: number;
      }
    // `unknownDays`: the week's days left out as unknown (`day-marks.ts`), said under the note;
    // absent in a note an older build cached.
    | {
        rule: 'kcal-off';
        averageKcal: number;
        targetKcal: number;
        days: number;
        unknownDays?: number;
      }
    | {
        rule: 'protein-low';
        shortDays: number;
        days: number;
        targetG: number;
        unknownDays?: number;
      }
    | { rule: 'weigh-in'; days: number }
    // A month (or, in January, the year) just closed: its highlights are ready (2026-12-21).
    | { rule: 'highlights'; period: string }
    | { rule: 'roadmap' }
    | { rule: 'quiz' }
  );

export type InboxRule = InboxMessage['rule'];

/**
 * Each rule's kind and destination, in the order notes of one day are listed:
 * what to do first, then what the data says, then what to read.
 */
export const RULE_META: Record<InboxRule, { kind: InboxKind; target: InboxTarget }> = {
  'not-training': { kind: 'reminder', target: 'train' },
  'weigh-in': { kind: 'reminder', target: 'checkin' },
  'volume-high': { kind: 'insight', target: 'metrics' },
  'volume-none': { kind: 'insight', target: 'metrics' },
  'kcal-off': { kind: 'insight', target: 'nutrition' },
  'protein-low': { kind: 'insight', target: 'nutrition' },
  highlights: { kind: 'insight', target: 'highlights' },
  roadmap: { kind: 'news', target: 'roadmap' },
  quiz: { kind: 'news', target: 'quiz' },
};

/** Rules in listing order (`RULE_META`'s). */
export const RULES = Object.keys(RULE_META) as InboxRule[];
