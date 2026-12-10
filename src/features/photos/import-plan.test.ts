import { describe, expect, it } from 'vitest';

import {
  draftGroups,
  exifTakenAt,
  fileNameTakenAt,
  isTooLong,
  settleFallback,
  tagDraft,
  toDraft,
  toImportGroups,
  type PickedMedia,
} from './import-plan';

const picked = (uri: string, extra: Partial<PickedMedia> = {}): PickedMedia => ({
  uri,
  assetId: null,
  kind: 'photo',
  durationMs: null,
  fileName: null,
  exif: null,
  ...extra,
});

describe('when a picked item was taken', () => {
  it('reads EXIF flat (Android) or nested (iOS), best key first', () => {
    expect(exifTakenAt({ DateTimeOriginal: '2026:11:03 07:41:22' })).toEqual(
      new Date(2026, 10, 3, 7, 41),
    );
    expect(exifTakenAt({ '{Exif}': { DateTimeOriginal: '2026:11:04 20:05:00' } })).toEqual(
      new Date(2026, 10, 4, 20, 5),
    );
    expect(exifTakenAt({ '{TIFF}': { DateTime: '2026:11:05 06:00:00' } })).toEqual(
      new Date(2026, 10, 5, 6, 0),
    );
  });

  it('refuses a stamp that is no real moment', () => {
    expect(exifTakenAt({ DateTimeOriginal: '0000:00:00 00:00:00' })).toBeNull();
    expect(exifTakenAt({ DateTimeOriginal: '2026:02:30 10:00:00' })).toBeNull();
    expect(exifTakenAt({ DateTimeOriginal: 42 })).toBeNull();
    expect(exifTakenAt(null)).toBeNull();
  });

  it('reads a camera’s file name, never a plain counter', () => {
    expect(fileNameTakenAt('PXL_20261103_074122345.mp4')).toEqual(new Date(2026, 10, 3, 7, 41));
    expect(fileNameTakenAt('VID_20261103_074122.mp4')).toEqual(new Date(2026, 10, 3, 7, 41));
    expect(fileNameTakenAt('IMG_1234.MOV')).toBeNull();
    expect(fileNameTakenAt(null)).toBeNull();
  });

  it('refuses a clip longer than three minutes', () => {
    expect(isTooLong(picked('a', { kind: 'video', durationMs: 180_000 }))).toBe(false);
    expect(isTooLong(picked('a', { kind: 'video', durationMs: 180_001 }))).toBe(true);
    expect(isTooLong(picked('a', { kind: 'video', durationMs: null }))).toBe(false);
  });
});

describe('grouping a batch', () => {
  const batch = toDraft([
    picked('a', { exif: { DateTimeOriginal: '2026:11:03 07:00:00' } }),
    picked('b', { exif: { DateTimeOriginal: '2026:11:10 07:00:00' } }),
    picked('c', { kind: 'video', durationMs: 9000, fileName: 'IMG_1.MOV' }),
    picked('d', { exif: { DateTimeOriginal: '2026:11:03 07:02:00' } }),
  ]);

  it('makes one check-in per date, newest first, the undated ones on the lifter’s date', () => {
    const groups = draftGroups(batch, '2026-12-10');
    expect(groups.map((g) => [g.date, g.undated, g.items.map((i) => i.key)])).toEqual([
      ['2026-12-10', true, ['c']],
      ['2026-11-10', false, ['b']],
      ['2026-11-03', false, ['a', 'd']],
    ]);
  });

  it('joins the undated items to a dated check-in when the lifter picks its date', () => {
    const groups = draftGroups(batch, '2026-11-03');
    expect(groups.map((g) => [g.date, g.undated, g.items.length])).toEqual([
      ['2026-11-10', false, 1],
      ['2026-11-03', true, 3],
    ]);
  });

  it('skips a file already in the batch', () => {
    expect(toDraft([picked('a'), picked('e')], batch).map((i) => i.key)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
  });

  // iOS copies every pick to a file of a new name: "Add more" on a photo already in the batch
  // hands it back under another uri, and only the library's id tells it is the same one.
  it('knows a photo picked again under a new file name by its library id', () => {
    const first = toDraft([picked('file:///cache/1.jpg', { assetId: 'PH-1' })]);
    const again = toDraft(
      [
        picked('file:///cache/2.jpg', { assetId: 'PH-1' }),
        picked('file:///cache/3.jpg', { assetId: 'PH-2' }),
      ],
      first,
    );
    expect(again.map((i) => [i.key, i.uri])).toEqual([
      ['PH-1', 'file:///cache/1.jpg'],
      ['PH-2', 'file:///cache/3.jpg'],
    ]);
  });

  it('writes the oldest check-in first, an undated item taken at noon on its date', () => {
    const groups = toImportGroups(batch, '2026-12-10');
    expect(groups.map((g) => g.date)).toEqual(['2026-11-03', '2026-11-10', '2026-12-10']);
    expect(groups[2].items[0].takenAt).toEqual(new Date(2026, 11, 10, 12));
    expect(groups[0].items[0].takenAt).toEqual(new Date(2026, 10, 3, 7, 0));
  });
});

describe('tagging', () => {
  const day = { DateTimeOriginal: '2026:11:03 07:00:00' };
  const batch = toDraft([
    picked('a', { exif: day }),
    picked('b', { exif: day }),
    picked('c', { exif: { DateTimeOriginal: '2026:11:10 07:00:00' } }),
    picked('v', { kind: 'video', exif: day }),
  ]);

  it('swaps when a photo takes a pose another photo of its check-in holds', () => {
    let items = tagDraft(batch, 'a', 'front', '2026-12-10');
    items = tagDraft(items, 'b', 'back', '2026-12-10');
    items = tagDraft(items, 'b', 'front', '2026-12-10');
    expect(items.map((i) => [i.key, i.pose])).toEqual([
      ['a', 'back'],
      ['b', 'front'],
      ['c', null],
      ['v', null],
    ]);
  });

  it('leaves another check-in’s photo and every clip alone', () => {
    let items = tagDraft(batch, 'c', 'front', '2026-12-10');
    items = tagDraft(items, 'v', 'front', '2026-12-10');
    items = tagDraft(items, 'a', 'front', '2026-12-10');
    expect(items.map((i) => i.pose)).toEqual(['front', null, 'front', 'front']);
  });

  it('drops an undated photo’s pose when its new date already has one', () => {
    const mixed = tagDraft(
      tagDraft(toDraft([picked('u')], batch), 'a', 'front', '2026-12-10'),
      'u',
      'front',
      '2026-12-10',
    );
    const settled = settleFallback(mixed, '2026-11-03');
    expect(settled.find((i) => i.key === 'a')?.pose).toBe('front');
    expect(settled.find((i) => i.key === 'u')?.pose).toBeNull();
  });
});
