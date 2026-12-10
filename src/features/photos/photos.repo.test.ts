import { beforeEach, describe, expect, it, vi } from 'vitest';

import { progressCheckins, progressPhotos } from '@/db/schema';
import { createTestDb } from '@/test/sqlite';

vi.mock('@/db/client', async () => ({ db: await createTestDb() }));
vi.mock('@/lib/crypto', () => ({ randomId: () => crypto.randomUUID() }));
// The files are the native side; the repo's job is the rows and which files go.
const deleted: string[] = [];
/** A source the image pipeline cannot read. */
const BROKEN = 'file:///cache/broken.jpg';
vi.mock('./media', () => ({
  persistPhoto: async (src: string, id: string) => {
    if (src === BROKEN) throw new Error('cannot decode');
    return {
      uri: `file:///docs/progress/${id}.jpg`,
      thumbUri: `file:///docs/progress/${id}_thumb.jpg`,
      width: 1620,
      height: 2160,
      bytes: 600_000,
    };
  },
  // A clip whose length the caller did not know: the player's reading stands in.
  persistVideo: async (_src: string, id: string, durationMs: number | null) => ({
    uri: `file:///docs/progress/${id}.mp4`,
    thumbUri: `file:///docs/progress/${id}_thumb.jpg`,
    width: 450,
    height: 600,
    bytes: 9_000_000,
    durationMs: durationMs == null ? 42_000 : null,
  }),
  mediaBytes: (uri: string) => (uri.includes('gone') ? 0 : 1234),
  deletePhotoFiles: (...uris: string[]) => deleted.push(...uris),
}));

const { db } = await import('@/db/client');
const repo = await import('./photos.repo');
type ImportItem = import('./photos.repo').ImportGroup['items'][number];

const U = 'u-1';

const wipe = () => {
  for (const table of [progressPhotos, progressCheckins]) db.delete(table).run();
  deleted.length = 0;
};

const photo = (checkinId: string, pose: 'front' | 'back' | null) =>
  repo.addMedia(U, { checkinId, kind: 'photo', pose, srcUri: 'file:///cache/shot.jpg' });

describe('addMedia', () => {
  beforeEach(wipe);

  it('replaces the photo of a pose on a retake, and deletes its files', async () => {
    const c = repo.createCheckin(U, '2026-11-10');
    const first = await photo(c.id, 'front');
    const retake = await photo(c.id, 'front');
    const rows = db.select().from(progressPhotos).all();
    expect(rows.map((r) => r.id)).toEqual([retake.id]);
    expect(deleted).toEqual([first.uri, first.thumbUri]);
  });

  it('keeps every clip and every photo without a pose', async () => {
    const c = repo.createCheckin(U, '2026-11-10');
    await photo(c.id, null);
    await photo(c.id, null);
    await repo.addMedia(U, {
      checkinId: c.id,
      kind: 'video',
      pose: null,
      srcUri: 'a.mp4',
      durationMs: 9000,
    });
    await repo.addMedia(U, {
      checkinId: c.id,
      kind: 'video',
      pose: null,
      srcUri: 'b.mp4',
      durationMs: 4000,
    });
    expect(db.select().from(progressPhotos).all()).toHaveLength(4);
  });

  it("refuses another account's check-in", async () => {
    const c = repo.createCheckin('u-2', '2026-11-10');
    await expect(photo(c.id, 'front')).rejects.toThrow();
  });

  it('starts a check-in with its first photo', async () => {
    const saved = await repo.addMedia(U, {
      checkinId: null,
      date: '2026-11-10',
      kind: 'photo',
      pose: 'front',
      srcUri: 'file:///cache/shot.jpg',
    });
    expect(repo.getCheckin(saved.checkinId ?? '', U)?.date).toBe('2026-11-10');
  });

  it('leaves no empty check-in behind when the first save fails', async () => {
    const save = repo.addMedia(U, {
      checkinId: null,
      date: '2026-11-10',
      kind: 'photo',
      pose: 'front',
      srcUri: BROKEN,
    });
    await expect(save).rejects.toThrow();
    expect(db.select().from(progressCheckins).all()).toEqual([]);
  });

  it('deletes the files it wrote when the row cannot be saved', async () => {
    const c = repo.createCheckin(U, '2026-11-10');
    const write = vi.spyOn(db, 'transaction').mockImplementationOnce(() => {
      throw new Error('disk full');
    });
    await expect(photo(c.id, 'front')).rejects.toThrow('disk full');
    write.mockRestore();
    expect(db.select().from(progressPhotos).all()).toEqual([]);
    expect(deleted).toHaveLength(2);
    expect(deleted.every((uri) => uri.startsWith('file:///docs/progress/'))).toBe(true);
  });
});

describe('setMediaPose', () => {
  beforeEach(wipe);

  it('swaps with the photo already holding that pose', async () => {
    const c = repo.createCheckin(U, '2026-11-10');
    const a = await photo(c.id, 'front');
    const b = await photo(c.id, 'back');
    repo.setMediaPose(a.id, U, 'back');
    expect(repo.getMedia(a.id, U)?.pose).toBe('back');
    expect(repo.getMedia(b.id, U)?.pose).toBe('front');
  });
});

describe('deleteMedia', () => {
  beforeEach(wipe);

  it('takes the check-in with its last item, and only then', async () => {
    const c = repo.createCheckin(U, '2026-11-10');
    const a = await photo(c.id, 'front');
    const b = await photo(c.id, 'back');
    repo.deleteMedia(a.id, U);
    expect(repo.getCheckin(c.id, U)).not.toBeNull();
    repo.deleteMedia(b.id, U);
    expect(repo.getCheckin(c.id, U)).toBeNull();
    expect(deleted).toEqual([a.uri, a.thumbUri, b.uri, b.thumbUri]);
  });

  it('never deletes for another account', async () => {
    const c = repo.createCheckin(U, '2026-11-10');
    const a = await photo(c.id, 'front');
    repo.deleteMedia(a.id, 'u-2');
    repo.deleteCheckin(c.id, 'u-2');
    expect(repo.getMedia(a.id, U)).not.toBeNull();
    expect(deleted).toEqual([]);
  });
});

describe('deleteCheckin', () => {
  beforeEach(wipe);

  it('removes the check-in, its rows and its files', async () => {
    const c = repo.createCheckin(U, '2026-11-10');
    const a = await photo(c.id, 'front');
    repo.deleteCheckin(c.id, U);
    expect(db.select().from(progressPhotos).all()).toEqual([]);
    expect(db.select().from(progressCheckins).all()).toEqual([]);
    expect(deleted).toEqual([a.uri, a.thumbUri]);
  });

  it('deletes many at once, passing over ids that are not the lifter’s', async () => {
    const a = repo.createCheckin(U, '2026-11-03');
    const b = repo.createCheckin(U, '2026-11-10');
    const kept = repo.createCheckin(U, '2026-11-17');
    const foreign = repo.createCheckin('u-2', '2026-11-17');
    await photo(a.id, 'front');
    await photo(b.id, 'front');
    await photo(kept.id, 'front');
    repo.deleteCheckins([a.id, b.id, foreign.id], U);
    expect(
      db
        .select()
        .from(progressCheckins)
        .all()
        .map((c) => c.id),
    ).toEqual([kept.id, foreign.id]);
    expect(db.select().from(progressPhotos).all()).toHaveLength(1);
    expect(deleted).toHaveLength(4);
  });
});

describe('sizes', () => {
  beforeEach(wipe);

  it('records what each item takes, and a clip’s length the player read', async () => {
    const c = repo.createCheckin(U, '2026-11-10');
    const p = await photo(c.id, 'front');
    const v = await repo.addMedia(U, {
      checkinId: c.id,
      kind: 'video',
      pose: 'back',
      srcUri: 'a.mp4',
      durationMs: null,
    });
    expect(p.byteSize).toBe(600_000);
    expect(v.byteSize).toBe(9_000_000);
    expect(v.durationMs).toBe(42_000);
    // A clip names a pose and replaces nothing.
    expect(v.pose).toBe('back');
  });

  it('measures the rows written before sizes were kept, once', () => {
    const c = repo.createCheckin(U, '2026-11-10');
    for (const [id, uri] of [
      ['old', 'old.jpg'],
      ['lost', 'gone.jpg'],
    ]) {
      db.insert(progressPhotos)
        .values({ id, userId: U, checkinId: c.id, uri, thumbUri: '', takenAt: new Date() })
        .run();
    }
    expect(repo.backfillMediaSizes(U)).toBe(2);
    expect(repo.getMedia('old', U)?.byteSize).toBe(1234);
    expect(repo.getMedia('lost', U)?.byteSize).toBe(0);
    expect(repo.backfillMediaSizes(U)).toBe(0);
  });
});

describe('importCheckins', () => {
  beforeEach(wipe);

  const item = (
    srcUri: string,
    pose: 'front' | 'back' | null,
    kind: 'photo' | 'video' = 'photo',
  ): ImportItem => ({ srcUri, kind, pose, durationMs: null, takenAt: new Date(2026, 10, 3, 7) });

  it('makes one new check-in per date, never joining one already there', async () => {
    const existing = repo.createCheckin(U, '2026-11-03');
    const progress: number[] = [];
    const ids = await repo.importCheckins(
      U,
      [
        { date: '2026-11-03', items: [item('a.jpg', 'front'), item('b.mp4', null, 'video')] },
        { date: '2026-11-10', items: [item('c.jpg', 'back')] },
      ],
      (done) => progress.push(done),
    );
    expect(progress).toEqual([1, 2, 3]);
    expect(ids).toHaveLength(2);
    expect(ids).not.toContain(existing.id);
    expect(ids.map((id) => repo.getCheckin(id, U)?.date)).toEqual(['2026-11-03', '2026-11-10']);
    const rows = db.select().from(progressPhotos).all();
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.kind === 'video')?.durationMs).toBe(42_000);
  });

  it('keeps a second photo of one pose without a pose', async () => {
    await repo.importCheckins(U, [
      { date: '2026-11-03', items: [item('a.jpg', 'front'), item('b.jpg', 'front')] },
    ]);
    const poses = db
      .select()
      .from(progressPhotos)
      .all()
      .map((r) => r.pose);
    expect(poses.sort()).toEqual(['front', null].sort());
  });

  // All or nothing: a file the pipeline cannot read names itself, and every file already
  // written goes with no row or check-in left behind.
  it('writes nothing when an item cannot be read, and says which', async () => {
    const run = repo.importCheckins(U, [
      { date: '2026-11-03', items: [item('a.jpg', 'front')] },
      { date: '2026-11-10', items: [item('b.jpg', 'back'), item(BROKEN, null)] },
    ]);
    await expect(run).rejects.toMatchObject({ index: 2 });
    await expect(run).rejects.toBeInstanceOf(repo.ImportItemError);
    expect(db.select().from(progressCheckins).all()).toEqual([]);
    expect(db.select().from(progressPhotos).all()).toEqual([]);
    expect(deleted).toHaveLength(4);
  });

  it('deletes every file it wrote when the rows cannot be saved', async () => {
    const write = vi.spyOn(db, 'transaction').mockImplementationOnce(() => {
      throw new Error('disk full');
    });
    const run = repo.importCheckins(U, [
      { date: '2026-11-03', items: [item('a.jpg', 'front'), item('b.jpg', 'back')] },
    ]);
    await expect(run).rejects.toThrow('disk full');
    write.mockRestore();
    expect(db.select().from(progressCheckins).all()).toEqual([]);
    expect(deleted).toHaveLength(4);
  });
});

describe('adoptLegacyPhotos', () => {
  beforeEach(wipe);

  const legacy = (id: string, takenAt: string) =>
    db
      .insert(progressPhotos)
      .values({
        id,
        userId: U,
        uri: `${id}.jpg`,
        thumbUri: `${id}_t.jpg`,
        takenAt: new Date(takenAt),
      })
      .run();

  it('files older photos into one check-in per local day, joining one already there', () => {
    const existing = repo.createCheckin(U, '2026-09-10');
    legacy('p1', '2026-09-10T08:00:00');
    legacy('p2', '2026-09-10T20:00:00');
    legacy('p3', '2026-09-17T08:00:00');
    expect(repo.adoptLegacyPhotos(U)).toBe(3);

    const rows = db.select().from(progressPhotos).all();
    const byId = new Map(rows.map((r) => [r.id, r]));
    expect(byId.get('p1')?.checkinId).toBe(existing.id);
    expect(byId.get('p2')?.checkinId).toBe(existing.id);
    const other = byId.get('p3')?.checkinId;
    expect(other).not.toBe(existing.id);
    expect(repo.getCheckin(other ?? '', U)?.date).toBe('2026-09-17');
    expect(byId.get('p1')?.pose).toBeNull();
  });

  it('does nothing the second time', () => {
    legacy('p1', '2026-09-10T08:00:00');
    repo.adoptLegacyPhotos(U);
    expect(repo.adoptLegacyPhotos(U)).toBe(0);
    expect(db.select().from(progressCheckins).all()).toHaveLength(1);
  });
});
