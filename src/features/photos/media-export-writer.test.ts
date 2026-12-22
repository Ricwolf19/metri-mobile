import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MediaExportPlan } from './media-export';

// An in-memory file system with the shape of expo-file-system's File / Directory: a file is
// its bytes under a uri, a directory is a prefix. Enough to read what the writers lay down.
const disk = new Map<string, Uint8Array>();
const dirs = new Set<string>();
const join = (...parts: (string | { uri: string })[]) =>
  parts.map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/$/, '')).join('/');

vi.mock('expo-file-system', () => {
  class MockDirectory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(...parts);
    }
    get exists() {
      return dirs.has(this.uri);
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1);
    }
    create() {
      dirs.add(this.uri);
    }
    delete() {
      dirs.delete(this.uri);
      for (const key of [...disk.keys()]) if (key.startsWith(`${this.uri}/`)) disk.delete(key);
    }
    createDirectory(name: string) {
      const dir = new MockDirectory(this.uri, name);
      dir.create();
      return dir;
    }
    createFile(name: string) {
      const file = new MockFile(this.uri, name);
      file.create();
      return file;
    }
  }
  class MockFile {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(...parts);
    }
    get exists() {
      return disk.has(this.uri);
    }
    get size() {
      return disk.get(this.uri)?.length ?? 0;
    }
    create() {
      disk.set(this.uri, new Uint8Array(0));
    }
    delete() {
      disk.delete(this.uri);
    }
    write(text: string) {
      disk.set(this.uri, new TextEncoder().encode(text));
    }
    async copy(to: MockFile | MockDirectory) {
      const bytes = disk.get(this.uri) ?? new Uint8Array(0);
      const name = this.uri.slice(this.uri.lastIndexOf('/') + 1);
      disk.set(to instanceof MockDirectory ? join(to, name) : to.uri, bytes);
    }
    open() {
      const uri = this.uri;
      const handle = {
        offset: 0,
        get size() {
          return disk.get(uri)?.length ?? 0;
        },
        readBytes(n: number) {
          const bytes = (disk.get(uri) ?? new Uint8Array(0)).slice(
            handle.offset,
            handle.offset + n,
          );
          handle.offset += bytes.length;
          return bytes;
        },
        writeBytes(bytes: Uint8Array) {
          const old = disk.get(uri) ?? new Uint8Array(0);
          const next = new Uint8Array(old.length + bytes.length);
          next.set(old);
          next.set(bytes, old.length);
          disk.set(uri, next);
        },
        close() {},
      };
      return handle;
    }
  }
  return {
    Directory: MockDirectory,
    File: MockFile,
    FileMode: { ReadOnly: 'r', WriteOnly: 'w' },
    Paths: { cache: new MockDirectory('cache') },
  };
});
vi.mock('./media', () => ({ mediaUri: (stored: string) => stored }));
vi.mock('@/features/app-lock/lock', () => ({
  keepUnlockedWhile: <T>(task: () => Promise<T>) => task(),
}));

const { Directory } = await import('expo-file-system');
const writer = await import('./media-export-writer');

/** 2.5 MB: more than two of the writer's 1 MB reads. */
const BIG = new Uint8Array(2_500_000).map((_, i) => i % 251);
/** Byte for byte, fast: `toEqual` walks a typed array an element at a time. */
const same = (a: Uint8Array | undefined, b: Uint8Array) =>
  a !== undefined && Buffer.from(a).equals(Buffer.from(b));
const at = new Date(2026, 10, 3, 8);

const plan: MediaExportPlan = {
  root: 'metri-progress-2026-12-10',
  fileCount: 3,
  checkins: [
    {
      folder: '2026-11-03',
      date: '2026-11-03',
      note: 'Fasted',
      bodyWeightKg: 82.4,
      files: [
        {
          id: 'm-a',
          src: 'docs/a.jpg',
          name: 'front.jpg',
          kind: 'photo',
          pose: 'front',
          takenAt: at,
          durationMs: null,
          bytes: 3,
        },
        {
          id: 'm-v',
          src: 'docs/v.mp4',
          name: 'clip-1.mp4',
          kind: 'video',
          pose: null,
          takenAt: at,
          durationMs: 9000,
          bytes: BIG.length,
        },
      ],
    },
    {
      folder: '2026-11-10',
      date: '2026-11-10',
      note: null,
      bodyWeightKg: null,
      files: [
        {
          id: 'm-gone',
          src: 'docs/gone.jpg',
          name: 'front.jpg',
          kind: 'photo',
          pose: 'front',
          takenAt: at,
          durationMs: null,
          bytes: 3,
        },
      ],
    },
  ],
};

beforeEach(() => {
  disk.clear();
  dirs.clear();
  disk.set('docs/a.jpg', new Uint8Array([1, 2, 3]));
  disk.set('docs/v.mp4', BIG);
});

describe('writeZips (iOS)', () => {
  it('streams the tree and its manifest into one zip, skipping a file that is gone', async () => {
    const progress: number[] = [];
    const out = await writer.writeZips(plan, (done) => progress.push(done), at);
    expect(out.missing).toBe(1);
    expect(progress).toEqual([1, 2, 3]);
    expect(out.uris).toEqual(['cache/metri-progress-2026-12-10.zip']);

    const zip = unzipSync(disk.get(out.uris[0]) ?? new Uint8Array(0));
    expect(Object.keys(zip).sort()).toEqual([
      'metri-progress-2026-12-10/2026-11-03/clip-1.mp4',
      'metri-progress-2026-12-10/2026-11-03/front.jpg',
      'metri-progress-2026-12-10/manifest.csv',
      'metri-progress-2026-12-10/manifest.json',
    ]);
    expect(same(zip['metri-progress-2026-12-10/2026-11-03/clip-1.mp4'], BIG)).toBe(true);
    expect(strFromU8(zip['metri-progress-2026-12-10/manifest.csv'])).toContain('Fasted,82.4');
  });

  // Owner's request, 2026-12-21: the Metrics timeline rides in the same zip as the photos.
  it('adds a caller’s text files at the root, beside the manifest', async () => {
    const out = await writer.writeZips(plan, () => {}, at, [
      { name: 'timeline.json', text: '{"format":"metri-timeline"}' },
    ]);
    const zip = unzipSync(disk.get(out.uris[0]) ?? new Uint8Array(0));
    expect(strFromU8(zip['metri-progress-2026-12-10/timeline.json'])).toBe(
      '{"format":"metri-timeline"}',
    );
    expect(zip['metri-progress-2026-12-10/manifest.json']).toBeTruthy();
  });

  it('streams a whole clip when the platform gives no offset or size', async () => {
    const { File } = await import('expo-file-system');
    const open = File.prototype.open;
    // As iOS answers when it cannot read them: null, never a number.
    const spy = vi.spyOn(File.prototype, 'open').mockImplementation(function (
      this: InstanceType<typeof File>,
      ...args: Parameters<typeof open>
    ) {
      const handle = open.apply(this, args);
      return Object.defineProperties(Object.create(handle) as typeof handle, {
        offset: { get: () => null },
        size: { get: () => null },
      });
    });
    const out = await writer.writeZips(plan, () => {}, at);
    spy.mockRestore();
    const zip = unzipSync(disk.get(out.uris[0]) ?? new Uint8Array(0));
    expect(same(zip['metri-progress-2026-12-10/2026-11-03/clip-1.mp4'], BIG)).toBe(true);
    expect(zip['metri-progress-2026-12-10/2026-11-03/front.jpg']).toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });
});

describe('writeToFolder (Android)', () => {
  it('writes a folder per date into the picked one, named files and the manifest', async () => {
    const picked = new Directory('content/tree');
    picked.create();
    const out = await writer.writeToFolder(picked, plan, () => {}, at);
    expect(out.missing).toBe(1);
    const root = 'content/tree/metri-progress-2026-12-10';
    expect(disk.get(`${root}/2026-11-03/front.jpg`)).toEqual(new Uint8Array([1, 2, 3]));
    expect(same(disk.get(`${root}/2026-11-03/clip-1.mp4`), BIG)).toBe(true);
    expect(disk.has(`${root}/manifest.json`)).toBe(true);
    expect(disk.has(`${root}/manifest.csv`)).toBe(true);
    // The staging copies are gone.
    expect([...disk.keys()].some((k) => k.startsWith('cache/'))).toBe(false);
  });

  it('takes back the folder it began when a copy fails', async () => {
    const picked = new Directory('content/tree');
    picked.create();
    const { File } = await import('expo-file-system');
    const copy = vi
      .spyOn(File.prototype, 'copy')
      .mockImplementationOnce(async () => {})
      .mockImplementationOnce(async () => {})
      .mockRejectedValueOnce(new Error('no space'));
    await expect(writer.writeToFolder(picked, plan, () => {}, at)).rejects.toThrow('no space');
    copy.mockRestore();
    expect([...disk.keys()].some((k) => k.startsWith('content/tree/metri-progress'))).toBe(false);
  });

  it('names the part-written folder when the provider refuses to take it back', async () => {
    const picked = new Directory('content/tree');
    picked.create();
    const { File } = await import('expo-file-system');
    const copy = vi.spyOn(File.prototype, 'copy').mockRejectedValueOnce(new Error('no space'));
    const remove = vi.spyOn(Directory.prototype, 'delete').mockImplementation(function (
      this: InstanceType<typeof Directory>,
    ) {
      // The staging folder in the cache goes; the provider's refuses.
      if (this.uri.startsWith('content/')) throw new Error('not allowed');
      dirs.delete(this.uri);
    });
    const failure = await writer.writeToFolder(picked, plan, () => {}, at).catch((e) => e);
    copy.mockRestore();
    remove.mockRestore();
    expect(failure).toBeInstanceOf(writer.LeftoverFolderError);
    expect(failure).toMatchObject({ folder: 'metri-progress-2026-12-10' });
    expect((failure as InstanceType<typeof writer.LeftoverFolderError>).reason).toEqual(
      new Error('no space'),
    );
  });
});
