import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { strToU8, Zip, ZipPassThrough } from 'fflate';

import { keepUnlockedWhile } from '@/features/app-lock/lock';

import { mediaUri } from './media';
import {
  manifestCsv,
  manifestJson,
  splitPlan,
  type ExportCheckin,
  type MediaExportPlan,
} from './media-export';

/**
 * Writing a `MediaExportPlan` out. Android: into a folder the lifter picks
 * (the Storage Access Framework's tree picker, `Directory.pickDirectoryAsync`),
 * a file at a time through the native copy, so the JS thread is free between
 * files and hundreds of them never freeze the progress. iOS has no folder a
 * picker lets us write into freely, so the same tree is streamed into zips
 * (`fflate`, stored, not deflated: photos and clips are compressed already)
 * that the caller hands to the share sheet, where "Save to Files" keeps them.
 */

export type ExportProgress = (done: number, total: number) => void;

/** A picker the lifter backed out of rejects; that is an answer, not a failure. */
const isCancel = (e: unknown): boolean =>
  /cancel/i.test(`${(e as { code?: string })?.code ?? ''} ${e instanceof Error ? e.message : ''}`);

/**
 * Android: the folder to write into, from the system's folder picker; null
 * when the lifter backed out. Picked BEFORE the blocking overlay goes up, so
 * the picker never opens over it.
 */
export const pickExportFolder = async (): Promise<Directory | null> => {
  try {
    return await keepUnlockedWhile(() => Directory.pickDirectoryAsync());
  } catch (e) {
    if (isCancel(e)) return null;
    throw e;
  }
};

/** A staging folder in the cache, emptied first: a file there is named as it lands. */
const stagingDir = (): Directory => {
  const dir = new Directory(Paths.cache, 'progress-export');
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true });
  return dir;
};

const source = (stored: string): File | null => {
  const file = new File(mediaUri(stored));
  return file.exists ? file : null;
};

/**
 * The export to a folder failed AND the folder it began could not be taken
 * back: `folder` is left, part-written, inside the one the lifter picked. The
 * caller says so, so it is never found later unexplained (nor doubled by a
 * retry, which writes a new one beside it). `reason` is what failed first.
 */
export class LeftoverFolderError extends Error {
  constructor(
    readonly folder: string,
    readonly reason: unknown,
  ) {
    super(`writeToFolder: the part-written folder "${folder}" could not be removed`);
  }
}

/**
 * Android: write the tree into a new folder inside the picked one. Each file is
 * copied into the cache under its export name, then into the picked folder (a
 * SAF copy keeps the source's name) — one at a time, so the cache never holds
 * more than one. A failure removes what was written and rethrows; when the
 * provider refuses the removal, it throws `LeftoverFolderError` instead. A file
 * gone from the phone is skipped and counted.
 */
export const writeToFolder = async (
  picked: Directory,
  plan: MediaExportPlan,
  onProgress: ExportProgress,
  exportedAt: Date,
): Promise<{ missing: number }> => {
  const root = picked.createDirectory(plan.root);
  const staging = stagingDir();
  let done = 0;
  let missing = 0;
  try {
    for (const checkin of plan.checkins) {
      const folder = root.createDirectory(checkin.folder);
      for (const file of checkin.files) {
        const src = source(file.src);
        if (src) {
          const staged = new File(staging, file.name);
          await src.copy(staged);
          try {
            await staged.copy(folder);
          } finally {
            staged.delete();
          }
        } else {
          missing += 1;
        }
        done += 1;
        onProgress(done, plan.fileCount);
      }
    }
    root.createFile('manifest.json', 'application/json').write(manifestJson(plan, exportedAt));
    root.createFile('manifest.csv', 'text/csv').write(manifestCsv(plan));
  } catch (e) {
    try {
      root.delete();
    } catch {
      // The provider refused: the part-written folder is the lifter's to remove, and named.
      throw new LeftoverFolderError(root.name, e);
    }
    throw e;
  } finally {
    try {
      staging.delete();
    } catch {
      // The cache is the OS's to clear.
    }
  }
  return { missing };
};

/** A zip without ZIP64 tops out at 4 GB: parts stay well under it. */
const PART_BYTES = 2_000_000_000;
/** Read a file a megabyte at a time: memory stays flat whatever a clip weighs. */
const CHUNK = 1 << 20;
/** Let a frame through every few chunks, so the progress and the overlay keep drawing. */
const CHUNKS_PER_YIELD = 4;

const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Stream one file into the zip as a stored entry. */
const addFile = async (zip: Zip, path: string, src: File, modified: Date): Promise<void> => {
  const entry = new ZipPassThrough(path);
  entry.mtime = modified;
  zip.add(entry);
  const handle = src.open(FileMode.ReadOnly);
  try {
    // The bytes are counted here, and a size the platform cannot give (null) reads to the end:
    // a null offset or size read as "done" cut a clip at its first megabyte, or left it empty.
    const size = handle.size;
    let read = 0;
    let chunks = 0;
    for (;;) {
      const bytes = handle.readBytes(CHUNK);
      read += bytes.length;
      const last = bytes.length === 0 || (size != null && read >= size);
      entry.push(bytes, last);
      if (last) return;
      chunks += 1;
      if (chunks % CHUNKS_PER_YIELD === 0) await nextFrame();
    }
  } finally {
    handle.close();
  }
};

const addText = (zip: Zip, path: string, text: string, modified: Date) => {
  const entry = new ZipPassThrough(path);
  entry.mtime = modified;
  zip.add(entry);
  entry.push(strToU8(text), true);
};

/** A text file a caller adds at the zip's root folder, beside the manifest (the timeline's JSON). */
export type ZipExtra = { name: string; text: string };

/** One zip: its check-ins under the plan's root folder, the manifest of those, and `extras`. */
const writeZip = async (
  plan: MediaExportPlan,
  checkins: ExportCheckin[],
  name: string,
  exportedAt: Date,
  step: () => void,
  extras: readonly ZipExtra[],
): Promise<{ uri: string; missing: number }> => {
  const target = new File(Paths.cache, name);
  if (target.exists) target.delete();
  target.create();
  const out = target.open(FileMode.WriteOnly);
  // The zip reports a failure through its callback, not by throwing.
  const state: { failure: Error | null } = { failure: null };
  const check = () => {
    if (state.failure) throw state.failure;
  };
  let missing = 0;
  const zip = new Zip((err, chunk) => {
    if (err) state.failure = err;
    else out.writeBytes(chunk);
  });
  try {
    for (const checkin of checkins) {
      for (const file of checkin.files) {
        const src = source(file.src);
        if (src)
          await addFile(zip, `${plan.root}/${checkin.folder}/${file.name}`, src, file.takenAt);
        else missing += 1;
        check();
        step();
      }
    }
    const part = { ...plan, checkins, fileCount: checkins.reduce((n, c) => n + c.files.length, 0) };
    addText(zip, `${plan.root}/manifest.json`, manifestJson(part, exportedAt), exportedAt);
    addText(zip, `${plan.root}/manifest.csv`, manifestCsv(part), exportedAt);
    for (const extra of extras) addText(zip, `${plan.root}/${extra.name}`, extra.text, exportedAt);
    zip.end();
    check();
  } catch (e) {
    out.close();
    target.delete();
    throw e;
  }
  out.close();
  return { uri: target.uri, missing };
};

/**
 * iOS (and the Metrics timeline export on both platforms): the tree as zips in
 * the cache — one, or parts of whole check-ins when the media passes
 * `PART_BYTES` — for the caller to share one after another and delete. Each
 * part carries `extras` at its root. A failure deletes the zips already built
 * and rethrows.
 */
export const writeZips = async (
  plan: MediaExportPlan,
  onProgress: ExportProgress,
  exportedAt: Date,
  extras: readonly ZipExtra[] = [],
): Promise<{ uris: string[]; missing: number }> => {
  const parts = splitPlan(plan, PART_BYTES);
  const uris: string[] = [];
  let missing = 0;
  let done = 0;
  const step = () => {
    done += 1;
    onProgress(done, plan.fileCount);
  };
  try {
    for (const [i, checkins] of parts.entries()) {
      const name = parts.length > 1 ? `${plan.root}-${i + 1}.zip` : `${plan.root}.zip`;
      const zip = await writeZip(plan, checkins, name, exportedAt, step, extras);
      uris.push(zip.uri);
      missing += zip.missing;
    }
  } catch (e) {
    for (const uri of uris) deleteCacheFile(uri);
    throw e;
  }
  return { uris, missing };
};

/** Remove a zip once it has been shared (best-effort: the cache is the OS's to clear). */
export const deleteCacheFile = (uri: string): void => {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // ignore
  }
};
