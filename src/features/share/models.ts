import type { SessionFormat, ShareLook, ShareMetric } from '@/components/ui';
import type { SessionCardModel } from '@/components/ui/share/card-model';
import type { TFunction } from '@/i18n';
import { numberText, type NumberStyle } from '@/lib/number-format';
import type { Units } from '@/lib/storage';

import { fromKgHalf } from '../training/progression';
import { durationText } from '../training/session-report';
import type { SessionSummary } from '../training/session.repo';
import { recordReason, sessionRecords, setText, topExerciseNote } from '../training/summary-copy';

/**
 * What a session card says, built as plain data so every place that shares a
 * session (the summary screen, a day in the calendar) renders the ONE template
 * and the copy is tested without a view. It reads the summary's own words
 * (`summary-copy.ts`): its records are `sessionRecords`', a set is `setText`'s,
 * a record's reason `recordReason`'s.
 * @see docs/share.md "Share cards".
 */

/** What a session card is made from: the summary as the summary screen and the day sheet read it. */
export type SessionShareData = {
  summary: SessionSummary;
  splitName: string;
  /** "Week 3", or null outside a program. */
  programLine: string | null;
  unit: Units;
};

/** How many records each format holds before the rest is counted ("+2 more"). */
const RECORDS_FIT: Record<SessionFormat, number> = { story: 4, square: 3 };

/**
 * The styles a session can be shared in, in the composer's order. Records only
 * when the session set one: a card that says "no records" is nobody's post, so
 * the style is left out rather than drawn empty.
 */
export const shareLooks = (summary: SessionSummary): ShareLook[] =>
  sessionRecords(summary.exercises).length
    ? ['summary', 'records', 'sticker']
    : ['summary', 'sticker'];

export const sessionShareModel = (
  input: SessionShareData & {
    look: ShareLook;
    format: SessionFormat;
    t: TFunction;
    /** The lifter's number style: the card writes numbers as the app does. */
    style: NumberStyle;
  },
): SessionCardModel => {
  const { summary, splitName, programLine, unit, look, format, t, style } = input;
  const records = sessionRecords(summary.exercises);
  const set = (weightKg: number, reps: number) => setText({ weightKg, reps }, unit, style);
  const duration: ShareMetric = {
    label: t('share.duration'),
    value: durationText(summary.durationSeconds),
  };
  const volume: ShareMetric = {
    label: t('share.volume'),
    value: `${numberText(fromKgHalf(summary.volumeKg, unit), style)} ${unit}`,
  };
  const sets: ShareMetric = { label: t('share.sets'), value: numberText(summary.setCount, style) };
  const prs: ShareMetric = { label: t('share.prs'), value: numberText(records.length, style) };
  const head = {
    title: splitName,
    subtitle: programLine ?? undefined,
    footer: t('share.footer'),
  };

  if (look === 'sticker') {
    return {
      look,
      title: head.title,
      subtitle: head.subtitle,
      metrics: [duration, volume, sets, prs],
    };
  }

  if (look === 'records') {
    const shown = records.slice(0, RECORDS_FIT[format]);
    const hidden = records.length - shown.length;
    return {
      look,
      eyebrow: t('share.newRecords'),
      ...head,
      records: shown.map((r) => ({
        name: r.name,
        set: set(r.record.weightKg, r.record.reps),
        reason: recordReason(r.record, unit, t, style),
      })),
      more: hidden > 0 ? t('share.more', { n: hidden }) : undefined,
    };
  }

  // The hero is the top exercise's top set, with why it is the top one. A top
  // set with no weight on it (a body-weight top exercise) is no headline: the
  // session's volume leads instead, and the top exercise sits under it.
  const { top } = summary;
  const lift = top && top.topKg > 0 ? top : null;
  return {
    look,
    eyebrow: t('share.workoutDone'),
    ...head,
    hero: lift
      ? {
          kind: 'lift',
          label: t('share.top'),
          name: lift.name,
          value: set(lift.topKg, lift.topReps),
          note: topExerciseNote(lift, unit, t, style),
        }
      : { kind: 'volume', label: volume.label, value: volume.value },
    highlight:
      !lift && top
        ? {
            label: t('share.top'),
            title: top.name,
            detail: set(top.topKg, top.topReps),
            note: topExerciseNote(top, unit, t, style),
          }
        : undefined,
    // Beside a volume hero the volume is not repeated: it already is the fourth stat.
    metrics: lift ? [duration, volume, sets, prs] : [duration, sets, prs],
  };
};
