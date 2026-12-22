import { fromCm, lengthUnitFor } from '@/features/body/units';
import { MIN_WEIGH_INS } from '@/features/body/weekly';
import { localDateKey } from '@/features/training/dates';
import { fromKg } from '@/features/training/progression';
import { formatClockTime } from '@/features/training/schedule';
import type { ProgressPhoto } from '@/db/schema';
import type { TFunction } from '@/i18n';
import { numberText, type NumberStyle } from '@/lib/number-format';
import type { ClockFormat, Units } from '@/lib/storage';

import { poseLabelKey } from './checkins';
import type { CheckinStats, CompareDelta } from './stats';

/**
 * How progress numbers read, everywhere they show (timeline, a check-in,
 * the comparison, a share card): one wording, the user's units and number
 * style, a sign on every change. Pure, so cards and screens can never disagree.
 */

/** "Cut · week 6", or null outside a phase. */
export const phaseLine = (t: TFunction, stats: CheckinStats): string | null =>
  stats.phase
    ? t('photos.phaseWeek', { phase: t(`goal.phase.${stats.phase.phase}`), week: stats.phase.week })
    : null;

/** "82.4", the number alone (a `Stat` draws the unit beside it) — a weekly average under `MIN_WEIGH_INS` readings gets a "~". */
export const avgWeightValue = (
  stats: CheckinStats,
  units: Units,
  style: NumberStyle,
): string | null =>
  stats.avgKg == null
    ? null
    : `${stats.weighIns < MIN_WEIGH_INS ? '~' : ''}${numberText(fromKg(stats.avgKg, units), style)}`;

/** "82.4 kg", "~82.4 kg". */
export const avgWeightText = (
  stats: CheckinStats,
  units: Units,
  style: NumberStyle,
): string | null => {
  const value = avgWeightValue(stats, units, style);
  return value == null ? null : `${value} ${units}`;
};

/** "84 cm" / "33.1 in". */
export const siteText = (cm: number | null, units: Units, style: NumberStyle): string | null =>
  cm == null ? null : `${numberText(fromCm(cm, units), style)} ${lengthUnitFor(units)}`;

const signed = (n: number, style: NumberStyle): string =>
  n === 0 ? '±0' : numberText(n, style, { sign: true });

/** "−6.2 kg", "+0.4 kg", "±0 kg". */
export const deltaWeightText = (
  kg: number | null,
  units: Units,
  style: NumberStyle,
): string | null => (kg == null ? null : `${signed(fromKg(kg, units), style)} ${units}`);

export const deltaSiteText = (
  cm: number | null,
  units: Units,
  style: NumberStyle,
): string | null =>
  cm == null ? null : `${signed(fromCm(cm, units), style)} ${lengthUnitFor(units)}`;

/** "84 days" / "1 day". */
export const daysText = (t: TFunction, delta: CompareDelta): string =>
  t(delta.days === 1 ? 'photos.dayOne' : 'photos.days', { n: delta.days });

/** A clip's length: "0:09", "1:05". */
export const clipLengthText = (ms: number | null): string | null => {
  if (ms == null) return null;
  const s = Math.max(1, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** What a screen reader hears for a thumbnail: "Play clip, 0:09", "Play Front clip, 1:05", "Open Front". */
export const mediaLabel = (
  t: TFunction,
  media: Pick<ProgressPhoto, 'kind' | 'pose' | 'durationMs'>,
): string => {
  if (media.kind === 'video') {
    const length = clipLengthText(media.durationMs) ?? '';
    return media.pose
      ? t('photos.openPoseClip', { pose: t(poseLabelKey(media.pose)), length })
      : t('photos.openClip', { length });
  }
  return t('photos.openPose', {
    pose: media.pose ? t(poseLabelKey(media.pose)) : t('photos.untagged'),
  });
};

const KB = 1000;
const MB = KB * 1000;
const GB = MB * 1000;

/**
 * Storage as the phone's own settings count it (1000s, not 1024s): "640 KB",
 * "12.4 MB", "412 MB", "1.27 GB". A decimal while the number is small enough
 * for it to matter; the unit is the same in every language.
 */
export const bytesParts = (bytes: number, style: NumberStyle): { value: string; unit: string } => {
  const [value, unit] =
    bytes >= GB
      ? [bytes / GB, 'GB']
      : bytes >= MB
        ? [bytes / MB, 'MB']
        : [Math.max(bytes, bytes > 0 ? KB : 0) / KB, 'KB'];
  const decimals = unit === 'GB' ? 2 : value < 100 && unit === 'MB' ? 1 : 0;
  return { value: numberText(value, style, { maxDecimals: decimals }), unit };
};

/** `bytesParts` as one string: "12.4 MB". */
export const bytesText = (bytes: number, style: NumberStyle): string => {
  const { value, unit } = bytesParts(bytes, style);
  return `${value} ${unit}`;
};

/** What a set of items takes on the phone; items not measured yet count as nothing. */
export const totalBytes = (items: readonly Pick<ProgressPhoto, 'byteSize'>[]): number =>
  items.reduce((sum, m) => sum + (m.byteSize ?? 0), 0);

/** The clock time a photo or clip was taken at, in the lifter's 24 h / 12 h format: "07:42", "7:42 AM". */
export const takenTimeText = (at: Date, clock: ClockFormat): string =>
  formatClockTime(at.getHours() * 60 + at.getMinutes(), clock);

/**
 * Whether a photo was taken on its check-in's own day (the camera's), or on
 * another (a photo picked from the gallery keeps the moment its file says): a
 * pose tile then names the day as well as the time.
 */
export const takenOnCheckinDay = (at: Date, checkinDate: string): boolean =>
  localDateKey(at) === checkinDate;
