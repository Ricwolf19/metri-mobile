import { and, desc, eq, isNull } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  progressCheckins,
  progressPhotos,
  type MediaAlign,
  type ProgressCheckin,
  type ProgressMediaKind,
  type ProgressPhoto,
  type ProgressPose,
} from '@/db/schema';
import { localDateKey } from '@/features/training/dates';
import { randomId } from '@/lib/crypto';

import { deletePhotoFiles, mediaBytes, persistPhoto, persistVideo, type SavedMedia } from './media';

/**
 * Progress check-ins and their media. Every read and write is scoped by owner:
 * the progress routes are reachable through `metri://` deep links, so an id
 * alone must never surface — or delete — another account's photo on a shared
 * device. Local-only: nothing here is synced or sent.
 */

/** Live: a user's check-ins, newest first. */
export const checkinsQuery = (userId: string) =>
  db
    .select()
    .from(progressCheckins)
    .where(eq(progressCheckins.userId, userId))
    .orderBy(desc(progressCheckins.date), desc(progressCheckins.createdAt));

/** Live: every photo and clip of a user (grouped per check-in by `groupCheckins`). */
export const mediaQuery = (userId: string) =>
  db.select().from(progressPhotos).where(eq(progressPhotos.userId, userId));

export const getMedia = (id: string, userId: string): ProgressPhoto | null =>
  db
    .select()
    .from(progressPhotos)
    .where(and(eq(progressPhotos.id, id), eq(progressPhotos.userId, userId)))
    .all()[0] ?? null;

export const getCheckin = (id: string, userId: string): ProgressCheckin | null =>
  db
    .select()
    .from(progressCheckins)
    .where(and(eq(progressCheckins.id, id), eq(progressCheckins.userId, userId)))
    .all()[0] ?? null;

export const createCheckin = (userId: string, date: string): ProgressCheckin => {
  const [row] = db
    .insert(progressCheckins)
    .values({ id: randomId(), userId, date })
    .returning()
    .all();
  return row;
};

export const updateCheckin = (
  id: string,
  userId: string,
  patch: { date?: string; note?: string | null },
): void => {
  db.update(progressCheckins)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(progressCheckins.id, id), eq(progressCheckins.userId, userId)))
    .run();
};

const mediaOf = (checkinId: string, userId: string): ProgressPhoto[] =>
  db
    .select()
    .from(progressPhotos)
    .where(and(eq(progressPhotos.checkinId, checkinId), eq(progressPhotos.userId, userId)))
    .all();

/**
 * Where a new photo or clip goes: a check-in that exists, or (`checkinId` null)
 * a new one dated `date`, created in the SAME transaction as the row — so a
 * save that fails leaves no empty check-in behind.
 */
type MediaTarget = { checkinId: string } | { checkinId: null; date: string };

export type NewMedia = MediaTarget & {
  kind: ProgressMediaKind;
  pose: ProgressPose | null;
  /** The camera's or the picker's file; copied in, never moved out of where it was. */
  srcUri: string;
  /** Clips only. */
  durationMs?: number | null;
  takenAt?: Date;
};

const persist = (
  kind: ProgressMediaKind,
  srcUri: string,
  id: string,
  durationMs: number | null,
): Promise<SavedMedia> =>
  kind === 'video' ? persistVideo(srcUri, id, durationMs) : persistPhoto(srcUri, id);

/** A row's measured columns: its size, and a clip's length (the caller's, else the player's). */
const measured = (kind: ProgressMediaKind, saved: SavedMedia, durationMs: number | null) => ({
  width: saved.width || null,
  height: saved.height || null,
  durationMs: kind === 'video' ? (durationMs ?? saved.durationMs ?? null) : null,
  byteSize: saved.bytes,
});

/**
 * Save a photo or clip into a check-in. A photo for a pose the check-in already
 * holds REPLACES it (a retake), files included — the new files are written
 * first, so a failed save never loses the old photo. A clip may name a pose
 * too (a posing round of it) and never replaces anything.
 */
export const addMedia = async (userId: string, input: NewMedia): Promise<ProgressPhoto> => {
  if (input.checkinId !== null && !getCheckin(input.checkinId, userId)) {
    throw new Error('addMedia: unknown check-in');
  }
  const id = randomId();
  const saved = await persist(input.kind, input.srcUri, id, input.durationMs ?? null);
  const replaced =
    input.checkinId !== null && input.kind === 'photo' && input.pose
      ? mediaOf(input.checkinId, userId).filter((m) => m.kind === 'photo' && m.pose === input.pose)
      : [];
  let row: ProgressPhoto;
  try {
    row = db.transaction((tx) => {
      const checkinId = input.checkinId ?? randomId();
      if (input.checkinId === null) {
        tx.insert(progressCheckins).values({ id: checkinId, userId, date: input.date }).run();
      }
      for (const old of replaced)
        tx.delete(progressPhotos).where(eq(progressPhotos.id, old.id)).run();
      const [inserted] = tx
        .insert(progressPhotos)
        .values({
          id,
          userId,
          checkinId,
          kind: input.kind,
          pose: input.pose,
          uri: saved.uri,
          thumbUri: saved.thumbUri,
          ...measured(input.kind, saved, input.durationMs ?? null),
          takenAt: input.takenAt ?? new Date(),
        })
        .returning()
        .all();
      return inserted;
    });
  } catch (e) {
    // No row points at the new files: they would sit in the private folder forever.
    deletePhotoFiles(saved.uri, saved.thumbUri);
    throw e;
  }
  for (const old of replaced) deletePhotoFiles(old.uri, old.thumbUri);
  return row;
};

/**
 * Re-tag a photo's pose. The photo already holding that pose in the same
 * check-in takes this one's old pose instead (a front/back mix-up is a swap),
 * so a check-in never holds two of one pose.
 */
export const setMediaPose = (id: string, userId: string, pose: ProgressPose | null): void => {
  const media = getMedia(id, userId);
  if (!media || media.pose === pose) return;
  db.transaction((tx) => {
    if (pose && media.checkinId && media.kind === 'photo') {
      tx.update(progressPhotos)
        .set({ pose: media.pose })
        .where(
          and(
            eq(progressPhotos.checkinId, media.checkinId),
            eq(progressPhotos.userId, userId),
            eq(progressPhotos.kind, 'photo'),
            eq(progressPhotos.pose, pose),
          ),
        )
        .run();
    }
    tx.update(progressPhotos).set({ pose }).where(eq(progressPhotos.id, id)).run();
  });
};

/** Remember how a photo lines up in the compare frame (null = reset). */
export const setMediaAlign = (id: string, userId: string, align: MediaAlign | null): void => {
  db.update(progressPhotos)
    .set({ align })
    .where(and(eq(progressPhotos.id, id), eq(progressPhotos.userId, userId)))
    .run();
};

/** Delete one photo or clip; a check-in left empty goes with it (an empty card is noise). */
export const deleteMedia = (id: string, userId: string): void => {
  const media = getMedia(id, userId);
  if (!media) return;
  const { checkinId } = media;
  const last = checkinId !== null && mediaOf(checkinId, userId).every((m) => m.id === id);
  db.transaction((tx) => {
    tx.delete(progressPhotos).where(eq(progressPhotos.id, id)).run();
    if (last && checkinId)
      tx.delete(progressCheckins).where(eq(progressCheckins.id, checkinId)).run();
  });
  deletePhotoFiles(media.uri, media.thumbUri);
};

/**
 * Delete check-ins with everything they hold, in ONE transaction (the
 * timeline's multi-select); the files go once the rows are gone. Ids that are
 * not the user's are passed over.
 */
export const deleteCheckins = (ids: readonly string[], userId: string): void => {
  const owned = ids.filter((id) => getCheckin(id, userId));
  if (!owned.length) return;
  const media = owned.flatMap((id) => mediaOf(id, userId));
  db.transaction((tx) => {
    for (const id of owned) {
      tx.delete(progressPhotos)
        .where(and(eq(progressPhotos.checkinId, id), eq(progressPhotos.userId, userId)))
        .run();
      tx.delete(progressCheckins).where(eq(progressCheckins.id, id)).run();
    }
  });
  for (const m of media) deletePhotoFiles(m.uri, m.thumbUri);
};

export const deleteCheckin = (id: string, userId: string): void => deleteCheckins([id], userId);

/** One picked photo or clip on its way in (`importCheckins`). */
type ImportItem = {
  /** The picker's file; copied in, never moved out of where it was. */
  srcUri: string;
  kind: ProgressMediaKind;
  pose: ProgressPose | null;
  durationMs: number | null;
  takenAt: Date;
};

/** The items of one date: they become ONE new check-in. */
export type ImportGroup = { date: string; items: readonly ImportItem[] };

/** The item at `index` (counted across every group, in order) could not be read in. */
export class ImportItemError extends Error {
  constructor(
    readonly index: number,
    readonly reason: unknown,
  ) {
    super(`importCheckins: item ${index} could not be saved`);
  }
}

/**
 * Bring a batch from the gallery in: each group a NEW check-in on its date —
 * never joined to one already there, so nothing the lifter took is replaced.
 * ALL or nothing: every file is written first (re-encoded and thumbnailed like
 * a camera shot, `onProgress` after each), then every row in one transaction;
 * a file that cannot be read (`ImportItemError`, naming it) or a write that
 * fails deletes the files already written, and no row is left. A second photo
 * of a pose in the same group keeps no pose (it lands under "Without a pose").
 * Returns the new check-ins' ids, in group order.
 */
export const importCheckins = async (
  userId: string,
  groups: readonly ImportGroup[],
  onProgress?: (done: number, total: number) => void,
): Promise<string[]> => {
  const items = groups.flatMap((g) => g.items);
  const written: (SavedMedia & { id: string })[] = [];
  try {
    for (const [index, item] of items.entries()) {
      const id = randomId();
      let saved: SavedMedia;
      try {
        saved = await persist(item.kind, item.srcUri, id, item.durationMs);
      } catch (e) {
        throw new ImportItemError(index, e);
      }
      written.push({ ...saved, id });
      onProgress?.(index + 1, items.length);
    }
    return db.transaction((tx) => {
      let at = 0;
      return groups.map((group) => {
        const checkinId = randomId();
        tx.insert(progressCheckins).values({ id: checkinId, userId, date: group.date }).run();
        const posed = new Set<ProgressPose>();
        for (const item of group.items) {
          const saved = written[at];
          at += 1;
          const pose =
            item.kind === 'photo' && item.pose && posed.has(item.pose) ? null : item.pose;
          if (item.kind === 'photo' && pose) posed.add(pose);
          tx.insert(progressPhotos)
            .values({
              id: saved.id,
              userId,
              checkinId,
              kind: item.kind,
              pose,
              uri: saved.uri,
              thumbUri: saved.thumbUri,
              ...measured(item.kind, saved, item.durationMs),
              takenAt: item.takenAt,
            })
            .run();
        }
        return checkinId;
      });
    });
  } catch (e) {
    for (const saved of written) deletePhotoFiles(saved.uri, saved.thumbUri);
    throw e;
  }
};

/**
 * Measure the rows written before sizes were kept (`byteSize` NULL): a stat of
 * each file, one transaction. Idempotent and cheap when there is nothing to do,
 * so the progress screens run it on mount beside `adoptLegacyPhotos`. A file
 * that is gone measures 0, so it is not measured again.
 */
export const backfillMediaSizes = (userId: string): number => {
  const rows = db
    .select({ id: progressPhotos.id, uri: progressPhotos.uri, thumbUri: progressPhotos.thumbUri })
    .from(progressPhotos)
    .where(and(eq(progressPhotos.userId, userId), isNull(progressPhotos.byteSize)))
    .all();
  if (!rows.length) return 0;
  const sizes = rows.map((r) => ({ id: r.id, bytes: mediaBytes(r.uri, r.thumbUri) }));
  db.transaction((tx) => {
    for (const { id, bytes } of sizes) {
      tx.update(progressPhotos).set({ byteSize: bytes }).where(eq(progressPhotos.id, id)).run();
    }
  });
  return rows.length;
};

/**
 * File the photos taken before check-ins existed: one check-in per local day
 * they were taken on (joining one already there), pose left unsaid.
 * Idempotent — it only ever touches rows with no check-in — and cheap when
 * there is nothing to do, so the progress screens run it on mount.
 */
export const adoptLegacyPhotos = (userId: string): number => {
  const orphans = db
    .select()
    .from(progressPhotos)
    .where(and(eq(progressPhotos.userId, userId), isNull(progressPhotos.checkinId)))
    .all();
  if (!orphans.length) return 0;
  db.transaction((tx) => {
    const byDate = new Map<string, string>();
    const existing = tx
      .select()
      .from(progressCheckins)
      .where(eq(progressCheckins.userId, userId))
      .all();
    for (const c of existing) if (!byDate.has(c.date)) byDate.set(c.date, c.id);
    for (const photo of orphans) {
      const date = localDateKey(photo.takenAt);
      let checkinId = byDate.get(date);
      if (!checkinId) {
        checkinId = randomId();
        tx.insert(progressCheckins)
          .values({ id: checkinId, userId, date, note: photo.note, createdAt: photo.takenAt })
          .run();
        byDate.set(date, checkinId);
      }
      tx.update(progressPhotos).set({ checkinId }).where(eq(progressPhotos.id, photo.id)).run();
    }
  });
  return orphans.length;
};
