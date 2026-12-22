import type { ProgressMediaKind, ProgressPose } from '@/db/schema';
import { localDateKey } from '@/features/training/dates';

import { CLIP_IMPORT_MAX_MS } from './capture-flow';
import type { ImportGroup } from './photos.repo';

/**
 * Bringing many photos and clips in from the gallery at once, kept pure: when
 * each was taken (the media's own date, else the one the lifter picks), the
 * check-ins they fall into (one per date), and the quick tagging step's rule —
 * one photo per pose in a check-in, a clash being a swap.
 */

/** One picked file as the picker reports it (`pickManyFromLibrary`). */
export type PickedMedia = {
  /** The picker's copy, a new file on every pick (iOS names each one afresh). */
  uri: string;
  /** The library's own id for the item, the same however often it is picked; null when the
   * picker cannot say (limited access, a file browsed to on Android). */
  assetId: string | null;
  kind: ProgressMediaKind;
  durationMs: number | null;
  fileName: string | null;
  exif: Record<string, unknown> | null;
};

/** A picked item in the tagging step. */
export type DraftItem = {
  /** Stable within a batch: the library's id of the item, else the picker's uri. */
  key: string;
  uri: string;
  kind: ProgressMediaKind;
  durationMs: number | null;
  /** 'YYYY-MM-DD' from the media itself; null = undated (it takes the lifter's date). */
  date: string | null;
  /** When it was taken, when the media says; null = not said. */
  takenAt: Date | null;
  pose: ProgressPose | null;
};

/** "2026:11:03 07:41:22" (EXIF's own shape) or "2026-11-03T07:41:22" → a local date and time. */
const STAMP = /^(\d{4})[:-](\d{2})[:-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/;
/** A camera's file name: "PXL_20261103_074122345.jpg", "VID_20261103_074122.mp4", "20261103_074122.mp4". */
const NAME_STAMP = /(?:^|[^\d])(\d{4})(\d{2})(\d{2})[_-](\d{2})(\d{2})(\d{2})/;

const valid = (y: number, m: number, d: number, h: number, min: number): Date | null => {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || h > 23 || min > 59) return null;
  const date = new Date(y, m - 1, d, h, min);
  // Rolled over (Feb 30th): not a real day.
  return date.getMonth() === m - 1 && date.getDate() === d ? date : null;
};

const parseStamp = (text: unknown, pattern: RegExp): Date | null => {
  if (typeof text !== 'string') return null;
  const m = pattern.exec(text);
  if (!m) return null;
  const [y, mo, d, h, min] = m.slice(1, 6).map((part) => Number(part ?? 0));
  return valid(y, mo, d, h, min);
};

/** EXIF keys holding when a photo was taken, best first. */
const EXIF_KEYS = ['DateTimeOriginal', 'DateTimeDigitized', 'DateTime'] as const;

/**
 * When a photo was taken by its EXIF, which iOS nests under "{Exif}" / "{TIFF}"
 * and Android keeps flat. Local wall time: EXIF carries no zone, and the day
 * it was taken on where it was taken is the check-in's day.
 */
export const exifTakenAt = (exif: Record<string, unknown> | null): Date | null => {
  if (!exif) return null;
  const nested = (group: string): Record<string, unknown> => {
    const value = exif[group];
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  };
  const sources = [exif, nested('{Exif}'), nested('{TIFF}')];
  for (const key of EXIF_KEYS) {
    for (const source of sources) {
      const at = parseStamp(source[key], STAMP);
      if (at) return at;
    }
  }
  return null;
};

/** When a camera named its file after the moment (Android's cameras do; iOS's "IMG_1234" does not). */
export const fileNameTakenAt = (fileName: string | null): Date | null =>
  parseStamp(fileName, NAME_STAMP);

/** The media's own date, when it says one: EXIF first, then a camera's file name. */
export const pickedTakenAt = (picked: PickedMedia): Date | null =>
  exifTakenAt(picked.exif) ?? fileNameTakenAt(picked.fileName);

/** A clip longer than three minutes is refused, as one recorded here would have stopped. */
export const isTooLong = (picked: PickedMedia): boolean =>
  picked.kind === 'video' && picked.durationMs != null && picked.durationMs > CLIP_IMPORT_MAX_MS;

/**
 * Picked files → draft items, untagged, skipping one already in the batch — by the library's id,
 * since "Add more" hands the same photo back under a new file name.
 */
export const toDraft = (
  picked: readonly PickedMedia[],
  already: readonly DraftItem[] = [],
): DraftItem[] => {
  const seen = new Set(already.map((i) => i.key));
  const next: DraftItem[] = [];
  for (const p of picked) {
    const key = p.assetId ?? p.uri;
    if (seen.has(key)) continue;
    seen.add(key);
    const takenAt = pickedTakenAt(p);
    next.push({
      key,
      uri: p.uri,
      kind: p.kind,
      durationMs: p.durationMs,
      date: takenAt ? localDateKey(takenAt) : null,
      takenAt,
      pose: null,
    });
  }
  return [...already, ...next];
};

/** The check-in an item falls into: its own date, else the lifter's. */
const dateOf = (item: DraftItem, fallback: string): string => item.date ?? fallback;

export type DraftGroup = {
  date: string;
  /** True when it holds the undated items (its date is the lifter's to pick). */
  undated: boolean;
  items: DraftItem[];
};

/** The batch as check-ins, newest first like the timeline; in each, the items in pick order. */
export const draftGroups = (items: readonly DraftItem[], fallback: string): DraftGroup[] => {
  const byDate = new Map<string, DraftGroup>();
  for (const item of items) {
    const date = dateOf(item, fallback);
    const group = byDate.get(date) ?? { date, undated: false, items: [] };
    if (item.date === null) group.undated = true;
    group.items.push(item);
    byDate.set(date, group);
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
};

/**
 * Tag an item. A photo given a pose another photo of its check-in holds swaps
 * with it (that one takes this one's old pose, or none), as re-tagging a saved
 * photo does — a check-in never holds two of one pose. A clip names any pose.
 */
export const tagDraft = (
  items: readonly DraftItem[],
  key: string,
  pose: ProgressPose | null,
  fallback: string,
): DraftItem[] => {
  const target = items.find((i) => i.key === key);
  if (!target || target.pose === pose) return [...items];
  const date = dateOf(target, fallback);
  return items.map((item) => {
    if (item.key === key) return { ...item, pose };
    const clash =
      pose !== null &&
      target.kind === 'photo' &&
      item.kind === 'photo' &&
      item.pose === pose &&
      dateOf(item, fallback) === date;
    return clash ? { ...item, pose: target.pose } : item;
  });
};

/**
 * Undated items moving to another date may land beside photos of the same pose:
 * the newcomers give theirs up, so the rule holds before anything is written.
 */
export const settleFallback = (items: readonly DraftItem[], fallback: string): DraftItem[] => {
  const taken = new Map<string, Set<ProgressPose>>();
  for (const item of items) {
    if (item.date === null || item.kind !== 'photo' || !item.pose) continue;
    const poses = taken.get(item.date) ?? new Set<ProgressPose>();
    poses.add(item.pose);
    taken.set(item.date, poses);
  }
  return items.map((item) => {
    if (item.date !== null || item.kind !== 'photo' || !item.pose) return item;
    const poses = taken.get(fallback) ?? new Set<ProgressPose>();
    if (poses.has(item.pose)) return { ...item, pose: null };
    poses.add(item.pose);
    taken.set(fallback, poses);
    return item;
  });
};

/** Noon on a day: an undated item's "taken" when only its check-in's date is known. */
const noonOf = (date: string): Date => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** The batch as the repo writes it (`importCheckins`): oldest check-in first, so it is created first. */
export const toImportGroups = (items: readonly DraftItem[], fallback: string): ImportGroup[] =>
  draftGroups(items, fallback)
    .reverse()
    .map((group) => ({
      date: group.date,
      items: group.items.map((item) => ({
        srcUri: item.uri,
        kind: item.kind,
        pose: item.pose,
        durationMs: item.durationMs,
        takenAt: item.takenAt ?? noonOf(group.date),
      })),
    }));
