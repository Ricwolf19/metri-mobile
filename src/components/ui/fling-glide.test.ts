import { describe, expect, it } from 'vitest';

import {
  FLING_MIN_SPEED,
  FLING_TIME_S,
  STALE_MS,
  flingGlide,
  releaseGlide,
  releaseVelocity,
  startTrack,
  trackStep,
} from './fling-glide';

describe('flingGlide', () => {
  // Owner's request, 2026-12-21: a fast flick toward the last exercise stopped dead.
  it('carries a flick on by its speed, decelerating from the finger’s speed', () => {
    const glide = flingGlide(100, 2000, 5000);
    expect(glide?.to).toBeCloseTo(100 + 2000 * FLING_TIME_S);
    // An ease-out cubic starts at 3 × distance / duration: the finger's speed.
    const start = (3 * (glide!.to - 100)) / (glide!.duration / 1000);
    expect(start).toBeCloseTo(2000);
  });

  it('glides back toward the start for a flick that way', () => {
    expect(flingGlide(800, -2000, 5000)?.to).toBeCloseTo(800 - 2000 * FLING_TIME_S);
  });

  it('settles AT an end, never past it, and sooner when cut short', () => {
    const cut = flingGlide(900, 3000, 1000);
    const free = flingGlide(0, 3000, 5000);
    expect(cut?.to).toBe(1000);
    expect(cut!.duration).toBeLessThan(free!.duration);
    expect(flingGlide(100, -3000, 1000)?.to).toBe(0);
  });

  it('reaches the end of a dozen chips in two fast flicks', () => {
    // 12 chips of ~110 dp on a 390 dp phone.
    const max = 12 * 110 - 390;
    const first = flingGlide(0, 2000, max)!;
    const second = flingGlide(first.to, 2000, max)!;
    expect(second.to).toBe(max);
  });

  it('lets a slow drag end where the finger left it', () => {
    expect(flingGlide(100, FLING_MIN_SPEED - 1, 5000)).toBeNull();
    expect(flingGlide(100, -(FLING_MIN_SPEED - 1), 5000)).toBeNull();
  });

  it('has nowhere to go at the end it heads for, or on a strip that fits', () => {
    expect(flingGlide(1000, 3000, 1000)).toBeNull();
    expect(flingGlide(0, -3000, 1000)).toBeNull();
    expect(flingGlide(0, 3000, 0)).toBeNull();
    expect(flingGlide(Number.NaN, 3000, 1000)).toBeNull();
  });
});

describe('the release velocity', () => {
  const dragged = (...samples: [number, number][]) =>
    samples.slice(1).reduce((track, [x, t]) => trackStep(track, x, t), startTrack(...samples[0]));

  it('follows the drag, smoothing a frame’s jitter', () => {
    const track = dragged([0, 0], [20, 16], [40, 32], [60, 48]);
    expect(track.v).toBeCloseTo(1250);
    expect(dragged([0, 0], [20, 16], [20, 16]).v).toBeCloseTo(1250);
  });

  it('takes its size from the report and its direction from the drag', () => {
    const toEnd = dragged([0, 0], [30, 16]);
    // Android reports the finger's way (negative when the content moves on); iOS the content's.
    expect(releaseVelocity(-2.5, toEnd, 20)).toBeCloseTo(2500);
    expect(releaseVelocity(2.5, toEnd, 20)).toBeCloseTo(2500);
    const toStart = dragged([300, 0], [270, 16]);
    expect(releaseVelocity(-2.5, toStart, 20)).toBeCloseTo(-2500);
  });

  it('falls back on the drag’s own speed, unless the finger had stopped', () => {
    const track = dragged([0, 0], [30, 16]);
    expect(releaseVelocity(undefined, track, 20)).toBeCloseTo(track.v);
    expect(releaseVelocity(0, track, 16 + STALE_MS + 1)).toBe(0);
  });
});

describe('releaseGlide', () => {
  const end = (x: number, velocity?: number) => ({
    contentOffset: { x },
    contentSize: { width: 1320 },
    layoutMeasurement: { width: 390 },
    velocity: velocity == null ? undefined : { x: velocity },
  });

  it('glides on from the release toward the end the drag was heading for, inside the strip', () => {
    const track = trackStep(startTrack(100, 0), 140, 16);
    expect(releaseGlide(end(140, -4), track, 20)).toMatchObject({ to: 930 });
    expect(releaseGlide(end(140, -1), track, 20)?.to).toBeCloseTo(140 + 1000 * FLING_TIME_S);
  });

  it('ends a drag let go at rest where it is', () => {
    const track = trackStep(startTrack(100, 0), 140, 16);
    expect(releaseGlide(end(140, 0), track, 16 + STALE_MS + 1)).toBeNull();
  });
});
