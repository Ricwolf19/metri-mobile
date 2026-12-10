import { describe, expect, it } from 'vitest';

import type { ProgressCheckin, ProgressPhoto, ProgressPose } from '@/db/schema';

import { groupCheckins } from './checkins';
import { manifestCsv, manifestJson, planMediaExport, splitPlan } from './media-export';

const checkin = (id: string, date: string, note: string | null = null): ProgressCheckin => ({
  id,
  userId: 'u',
  date,
  note,
  createdAt: new Date(`${date}T08:00:00`),
  updatedAt: new Date(`${date}T08:00:00`),
});

let seq = 0;
const media = (
  checkinId: string,
  pose: ProgressPose | null,
  kind: 'photo' | 'video' = 'photo',
  ext = kind === 'video' ? 'mp4' : 'jpg',
): ProgressPhoto => {
  seq += 1;
  return {
    id: `m${seq}`,
    userId: 'u',
    uri: `file:///docs/progress/m${seq}.${ext}`,
    thumbUri: `file:///docs/progress/m${seq}_thumb.jpg`,
    takenAt: new Date(2026, 10, 3, 8, seq),
    weightKg: null,
    note: null,
    checkinId,
    kind,
    pose,
    width: null,
    height: null,
    durationMs: kind === 'video' ? 65_400 : null,
    byteSize: kind === 'video' ? 90_000_000 : 600_000,
    align: null,
    createdAt: new Date(),
  };
};

// Newest first, as `useProgressLog` reads them: two check-ins on one day, one a week earlier.
const entries = groupCheckins(
  [
    checkin('c3', '2026-11-10', 'Evening, "pumped"'),
    checkin('c2', '2026-11-10'),
    checkin('c1', '2026-11-03', 'Fasted'),
  ],
  [
    media('c1', 'back'),
    media('c1', 'front'),
    media('c1', null),
    media('c1', null, 'video', 'mov'),
    media('c1', 'front', 'video'),
    media('c2', 'front'),
    media('c3', null, 'video'),
  ],
);

const plan = planMediaExport(entries, new Map([['2026-11-03', 82.4]]), '2026-12-10');

describe('planMediaExport', () => {
  it('puts each check-in in a folder of its date, oldest first, a second one that day numbered', () => {
    expect(plan.root).toBe('metri-progress-2026-12-10');
    expect(plan.checkins.map((c) => c.folder)).toEqual([
      '2026-11-03',
      '2026-11-10',
      '2026-11-10-2',
    ]);
    expect(plan.fileCount).toBe(7);
  });

  it('names a posed photo by its pose, the others and the clips by their order', () => {
    expect(plan.checkins[0].files.map((f) => f.name)).toEqual([
      'front.jpg',
      'back.jpg',
      'photo-1.jpg',
      'clip-1.mov',
      'clip-2.mp4',
    ]);
  });

  it('carries the note and that day’s weigh-in, when there is one', () => {
    expect(plan.checkins[0]).toMatchObject({ note: 'Fasted', bodyWeightKg: 82.4 });
    expect(plan.checkins[1].bodyWeightKg).toBeNull();
  });
});

describe('the manifest', () => {
  it('lists every file as JSON with machine numbers', () => {
    const json = JSON.parse(manifestJson(plan, new Date('2026-12-10T12:00:00Z'))) as {
      exportedAt: string;
      checkins: { folder: string; files: { file: string; pose: string | null }[] }[];
    };
    expect(json.exportedAt).toBe('2026-12-10T12:00:00.000Z');
    expect(json.checkins[0].files[4]).toMatchObject({ file: 'clip-2.mp4', pose: 'front' });
  });

  it('writes one CSV row per file, quoting what a spreadsheet would split', () => {
    const lines = manifestCsv(plan).replace('﻿', '').trim().split('\r\n');
    expect(lines[0]).toBe(
      'date,folder,file,kind,pose,note,body_weight_kg,taken_at,duration_s,bytes',
    );
    expect(lines).toHaveLength(8);
    expect(lines[1]).toMatch(
      /^2026-11-03,2026-11-03,2026-11-03\/front\.jpg,photo,front,Fasted,82\.4,/,
    );
    expect(lines[5]).toContain(',65.4,90000000');
    expect(lines[7]).toContain('"Evening, ""pumped"""');
  });
});

describe('splitPlan', () => {
  it('cuts the zips at whole check-ins under the budget', () => {
    expect(splitPlan(plan, 10_000_000_000).map((p) => p.length)).toEqual([3]);
    // The first check-in alone passes 100 MB: it still goes whole, in a zip of its own.
    expect(splitPlan(plan, 100_000_000).map((p) => p.map((c) => c.folder))).toEqual([
      ['2026-11-03'],
      ['2026-11-10', '2026-11-10-2'],
    ]);
  });
});
