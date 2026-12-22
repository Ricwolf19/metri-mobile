import { describe, expect, it } from 'vitest';

import type { ProgressCheckin, ProgressPhoto, ProgressPose } from '@/db/schema';

import {
  commonestPose,
  comparable,
  filterTimeline,
  ghostFor,
  groupCheckins,
  nextMissingPose,
  poseTakenElsewhere,
} from './checkins';
import {
  avgWeightText,
  bytesText,
  deltaWeightText,
  takenOnCheckinDay,
  takenTimeText,
  totalBytes,
} from './format';
import { joinMediaUri } from './media-path';
import { checkinStats, compareDelta, phaseOn } from './stats';

const checkin = (id: string, date: string): ProgressCheckin => ({
  id,
  userId: 'u',
  date,
  note: null,
  createdAt: new Date(`${date}T08:00:00`),
  updatedAt: new Date(`${date}T08:00:00`),
});

let seq = 0;
const media = (
  checkinId: string | null,
  pose: ProgressPose | null,
  kind: 'photo' | 'video' = 'photo',
): ProgressPhoto => {
  seq += 1;
  return {
    id: `m${seq}`,
    userId: 'u',
    uri: `m${seq}.jpg`,
    thumbUri: `m${seq}_thumb.jpg`,
    takenAt: new Date(2026, 10, 1, 8, seq),
    weightKg: null,
    note: null,
    checkinId,
    kind,
    pose,
    width: null,
    height: null,
    durationMs: kind === 'video' ? 8000 : null,
    byteSize: null,
    align: null,
    createdAt: new Date(),
  };
};

describe('groupCheckins', () => {
  it('orders photos by pose, keeps clips apart and drops media of no check-in', () => {
    const c = checkin('c1', '2026-11-10');
    const [entry] = groupCheckins(
      [c],
      [media('c1', 'flex'), media('c1', 'front'), media('c1', null, 'video'), media(null, 'back')],
    );
    expect(entry.photos.map((p) => p.pose)).toEqual(['front', 'flex']);
    expect(entry.videos).toHaveLength(1);
  });
});

describe('nextMissingPose', () => {
  it('walks the poses in capture order, wrapping from where it starts', () => {
    const [entry] = groupCheckins(
      [checkin('c1', '2026-11-10')],
      [media('c1', 'front'), media('c1', 'left')],
    );
    expect(nextMissingPose(entry)).toBe('back');
    expect(nextMissingPose(entry, 'left')).toBe('right');
    expect(nextMissingPose(null)).toBe('front');
  });

  it('is null once every pose is in', () => {
    const c = checkin('c1', '2026-11-10');
    const [entry] = groupCheckins(
      [c],
      (['front', 'back', 'left', 'right', 'flex'] as const).map((p) => media('c1', p)),
    );
    expect(nextMissingPose(entry)).toBeNull();
  });
});

describe('ghostFor', () => {
  const entries = groupCheckins(
    [checkin('c3', '2026-11-17'), checkin('c2', '2026-11-10'), checkin('c1', '2026-11-03')],
    [media('c3', 'front'), media('c2', 'back'), media('c1', 'front')],
  );

  it('lays the latest earlier photo of the pose over the camera, skipping the check-in itself', () => {
    expect(ghostFor(entries, 'front', { id: null, date: '2026-11-18' })?.checkinId).toBe('c3');
    expect(ghostFor(entries, 'front', { id: 'c3', date: '2026-11-17' })?.checkinId).toBe('c1');
  });

  // Owner's report, 2026-12-10: the ghost's switch and strength showed over a pose that had no
  // earlier photo, because a LATER check-in's stood in for "last time".
  it('has no ghost when only a later check-in has the pose, or none does', () => {
    expect(ghostFor(entries, 'back', { id: 'c1', date: '2026-11-03' })).toBeNull();
    expect(ghostFor(entries, 'flex', { id: null, date: '2026-11-18' })).toBeNull();
    expect(poseTakenElsewhere(entries, 'back', 'c1')).toBe(true);
    expect(poseTakenElsewhere(entries, 'flex', null)).toBe(false);
  });

  it('passes over a photo whose file is gone for the one before it', () => {
    const gone = entries[0].photos[0].id;
    const ghost = ghostFor(
      entries,
      'front',
      { id: null, date: '2026-11-18' },
      (p) => p.id !== gone,
    );
    expect(ghost?.checkinId).toBe('c1');
  });
});

describe('timeline filters', () => {
  const entries = groupCheckins(
    [checkin('c2', '2026-11-10'), checkin('c1', '2026-11-03')],
    [media('c2', 'front'), media('c2', null, 'video'), media('c1', 'front'), media('c1', 'back')],
  );

  it('keeps check-ins holding the pose, or a clip', () => {
    expect(filterTimeline(entries, 'back').map((e) => e.checkin.id)).toEqual(['c1']);
    expect(filterTimeline(entries, 'video').map((e) => e.checkin.id)).toEqual(['c2']);
    expect(filterTimeline(entries, 'all')).toHaveLength(2);
  });

  it('compares oldest first on the pose most check-ins share', () => {
    expect(commonestPose(entries)).toBe('front');
    expect(comparable(entries, 'front').map((e) => e.checkin.id)).toEqual(['c1', 'c2']);
  });
});

describe('checkinStats', () => {
  const weighIns = [
    { date: '2026-11-01', weightKg: 90 },
    { date: '2026-11-04', weightKg: 82 },
    { date: '2026-11-08', weightKg: 81 },
    { date: '2026-11-10', weightKg: 80 },
  ];
  const tape = [
    { date: '2026-10-20', valueCm: 90 },
    { date: '2026-11-02', valueCm: 86 },
  ];

  it('averages the seven days ending on the check-in and reads tape from the last two weeks', () => {
    const stats = checkinStats('2026-11-10', { weighIns, tape, goals: [] });
    expect(stats.avgKg).toBe(81);
    expect(stats.weighIns).toBe(3);
    expect(stats.siteCm).toBe(86);
    expect(checkinStats('2026-11-20', { weighIns, tape, goals: [] }).siteCm).toBeNull();
  });

  it('names the phase and its week, the newest started one winning', () => {
    const goals = [
      { phase: 'bulk' as const, startDate: '2026-06-01', endedAt: new Date(2026, 8, 30) },
      { phase: 'cut' as const, startDate: '2026-10-01', endedAt: null },
    ];
    expect(phaseOn(goals, '2026-11-10')).toEqual({ phase: 'cut', week: 6 });
    expect(phaseOn(goals, '2026-07-01')).toEqual({ phase: 'bulk', week: 5 });
    expect(phaseOn(goals, '2026-05-01')).toBeNull();
  });

  it('measures a comparison from before to after', () => {
    const before = {
      date: '2026-11-03',
      stats: checkinStats('2026-11-03', { weighIns, tape, goals: [] }),
    };
    const after = {
      date: '2026-11-10',
      stats: checkinStats('2026-11-10', { weighIns, tape, goals: [] }),
    };
    expect(compareDelta(before, after)).toEqual({ days: 7, kg: -9, cm: 0 });
  });
});

describe('format', () => {
  it('marks a thin average and signs every change', () => {
    expect(
      avgWeightText({ avgKg: 81.25, weighIns: 2, siteCm: null, phase: null }, 'kg', 'comma-point'),
    ).toBe('~81.3 kg');
    expect(deltaWeightText(-6.2, 'kg', 'comma-point')).toBe('−6.2 kg');
    expect(deltaWeightText(0, 'kg', 'comma-point')).toBe('±0 kg');
  });

  it("writes the lifter's number style", () => {
    expect(
      avgWeightText({ avgKg: 81.25, weighIns: 7, siteCm: null, phase: null }, 'kg', 'point-comma'),
    ).toBe('81,3 kg');
    expect(deltaWeightText(0.4, 'kg', 'space-comma')).toBe('+0,4 kg');
  });

  it('counts storage as the phone does, in the lifter’s number style', () => {
    expect(bytesText(0, 'comma-point')).toBe('0 KB');
    expect(bytesText(300, 'comma-point')).toBe('1 KB');
    expect(bytesText(640_000, 'comma-point')).toBe('640 KB');
    expect(bytesText(12_430_000, 'point-comma')).toBe('12,4 MB');
    expect(bytesText(412_600_000, 'comma-point')).toBe('413 MB');
    expect(bytesText(1_274_000_000, 'comma-point')).toBe('1.27 GB');
    expect(totalBytes([{ byteSize: 10 }, { byteSize: null }, { byteSize: 5 }])).toBe(15);
  });
});

// Owner's request, 2026-12-21: the exact moment each photo was taken, on the check-in too.
describe('when a photo was taken', () => {
  const at = new Date(2026, 11, 21, 7, 5);
  it('writes the time in the lifter’s clock', () => {
    expect(takenTimeText(at, '24')).toBe('07:05');
    expect(takenTimeText(at, '12')).toBe('7:05 AM');
  });

  it('tells a photo taken on its check-in’s day from one picked from another', () => {
    expect(takenOnCheckinDay(at, '2026-12-21')).toBe(true);
    expect(takenOnCheckinDay(at, '2026-12-14')).toBe(false);
  });
});

describe('joinMediaUri', () => {
  it('finds a stored file by its name in the current folder', () => {
    expect(joinMediaUri('file:///new/progress/', 'file:///old/progress/abc.jpg')).toBe(
      'file:///new/progress/abc.jpg',
    );
    expect(joinMediaUri('file:///new/progress', 'abc.jpg')).toBe('file:///new/progress/abc.jpg');
    expect(joinMediaUri('file:///new/progress/', '')).toBe('');
  });
});
