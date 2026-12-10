import { describe, expect, it } from 'vitest';

import { EDGE_SPEED, FULL_SPEED_AT, autoscrollSpeed } from './autoscroll-speed';

describe('autoscrollSpeed', () => {
  it('keeps the plain speed at the zone’s inner border and outside it', () => {
    expect(autoscrollSpeed(0)).toBe(1);
    expect(autoscrollSpeed(-0.2)).toBe(1);
  });

  it('reaches the edge speed before the very edge, and holds it past', () => {
    expect(EDGE_SPEED).toBeGreaterThanOrEqual(4);
    expect(EDGE_SPEED).toBeLessThanOrEqual(5);
    expect(autoscrollSpeed(FULL_SPEED_AT)).toBe(EDGE_SPEED);
    expect(autoscrollSpeed(1)).toBe(EDGE_SPEED);
    expect(autoscrollSpeed(1.4)).toBe(EDGE_SPEED);
  });

  it('rises with the depth, never back', () => {
    let last = autoscrollSpeed(0);
    for (let d = 0.05; d <= 1; d += 0.05) {
      const speed = autoscrollSpeed(d);
      expect(speed).toBeGreaterThanOrEqual(last);
      last = speed;
    }
  });

  it('is halfway at half the ramp', () => {
    expect(autoscrollSpeed(FULL_SPEED_AT / 2)).toBeCloseTo(1 + (EDGE_SPEED - 1) / 2, 10);
  });

  // Smooth: no jump as the finger crosses into the zone or reaches the edge.
  it('starts and ends flat', () => {
    const e = 0.001;
    expect(autoscrollSpeed(e) - autoscrollSpeed(0)).toBeLessThan(0.0001);
    expect(autoscrollSpeed(FULL_SPEED_AT) - autoscrollSpeed(FULL_SPEED_AT - e)).toBeLessThan(
      0.0001,
    );
  });

  it('reads a depth it cannot use as the plain speed', () => {
    expect(autoscrollSpeed(Number.NaN)).toBe(1);
    expect(autoscrollSpeed(Number.POSITIVE_INFINITY)).toBe(1);
  });
});
