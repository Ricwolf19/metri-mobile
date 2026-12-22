import { describe, expect, it } from 'vitest';

import type { ProgressPhoto, ProgressPose } from '@/db/schema';

import {
  nextTimer,
  OVERLAY_DEFAULT,
  poseAfterSave,
  poseOnModeSwitch,
  readOverlayLook,
  recordedMs,
  recordingText,
  takenPoses,
} from './capture-flow';
import type { CheckinEntry } from './checkins';

describe('nextTimer', () => {
  it('cycles off → 3 → 5 → 10 → off', () => {
    expect(nextTimer(0)).toBe(3);
    expect(nextTimer(3)).toBe(5);
    expect(nextTimer(5)).toBe(10);
    expect(nextTimer(10)).toBe(0);
  });
});

describe('poseAfterSave', () => {
  const done = (...poses: ProgressPose[]) => new Set(poses);

  it('moves on in capture order', () => {
    expect(poseAfterSave(done(), 'front')).toBe('back');
    expect(poseAfterSave(done('front'), 'back')).toBe('left');
  });

  it('skips poses already in and wraps round to the ones missed', () => {
    expect(poseAfterSave(done('left', 'right'), 'back')).toBe('flex');
    expect(poseAfterSave(done('back', 'left', 'right'), 'flex')).toBe('front');
  });

  it('is null once the fifth is in, and a retake of a done pose still finds the gap', () => {
    expect(poseAfterSave(done('front', 'back', 'left', 'right'), 'flex')).toBeNull();
    expect(poseAfterSave(done('front', 'back', 'left', 'flex'), 'front')).toBe('right');
  });
});

describe('clip timing', () => {
  it('caps a clip at three minutes however late the stop lands', () => {
    expect(recordedMs(1000, 8200)).toBe(7200);
    expect(recordedMs(1000, 181_400)).toBe(180_000);
    expect(recordingText(7900)).toBe('0:07 / 3:00');
    expect(recordingText(65_200)).toBe('1:05 / 3:00');
    expect(recordingText(200_000)).toBe('3:00 / 3:00');
  });
});

describe('the pose per mode', () => {
  const at = (id: string, pose: ProgressPose | null, kind: 'photo' | 'video') =>
    ({ id, pose, kind }) as ProgressPhoto;
  const entry: CheckinEntry = {
    checkin: {} as CheckinEntry['checkin'],
    photos: [at('p1', 'front', 'photo'), at('p2', null, 'photo')],
    videos: [at('v1', 'back', 'video'), at('v2', null, 'video')],
  };

  it('checks the poses with a photo in photo mode, with a clip in clip mode', () => {
    expect([...takenPoses(entry, 'photo')]).toEqual(['front']);
    expect([...takenPoses(entry, 'video')]).toEqual(['back']);
    expect(takenPoses(null, 'photo').size).toBe(0);
  });

  // Owner's report, 2026-12-10: in clip mode the pose could not be switched. A clip may name
  // none; a photo always names one, so leaving "no pose" for photos lands on a missing one.
  it('keeps the pose across a switch, and gives a photo one when the clip had none', () => {
    expect(poseOnModeSwitch('video', 'left', 'back')).toBe('left');
    expect(poseOnModeSwitch('photo', 'left', 'back')).toBe('left');
    expect(poseOnModeSwitch('photo', null, 'back')).toBe('back');
    expect(poseOnModeSwitch('photo', null, null)).toBe('front');
    expect(poseOnModeSwitch('video', null, 'back')).toBeNull();
  });
});

describe('readOverlayLook', () => {
  // Owner's request, 2026-12-21: the pose guide by default, at a low strength, remembered per
  // device — and whatever an older build stored never breaks the camera.
  it('opens on the pose guide, shown, at 10 %', () => {
    expect(readOverlayLook(null)).toEqual(OVERLAY_DEFAULT);
    expect(OVERLAY_DEFAULT).toEqual({ shown: true, source: 'guide', strength: 0.1 });
  });

  it('keeps what was stored and reads anything else field by field as the default', () => {
    expect(readOverlayLook({ shown: false, source: 'last', strength: 0.4 })).toEqual({
      shown: false,
      source: 'last',
      strength: 0.4,
    });
    expect(readOverlayLook({ source: 'ghost', strength: 'high', shown: 1 })).toEqual(
      OVERLAY_DEFAULT,
    );
    expect(readOverlayLook({ strength: 3 }).strength).toBe(1);
    expect(readOverlayLook([]).source).toBe('guide');
  });
});
