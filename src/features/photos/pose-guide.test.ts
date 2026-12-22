import { describe, expect, it } from 'vitest';

import { POSES } from './checkins';
import { GUIDE_BOX, guideLook, poseFigure, poseHowToKey, smoothPath } from './pose-guide';

/** Every x, y pair a path names (its points and its curves' handles). */
const coords = (d: string): [number, number][] => {
  const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const pairs: [number, number][] = [];
  for (let i = 0; i + 1 < n.length; i += 2) pairs.push([n[i], n[i + 1]]);
  return pairs;
};

describe('smoothPath', () => {
  it('closes a curve through every point, one cubic per point', () => {
    const d = smoothPath([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
    expect(d.startsWith('M0 0')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d.match(/C/g)).toHaveLength(3);
  });

  it('draws nothing from fewer than three points', () => {
    expect(smoothPath([[1, 1]])).toBe('');
  });
});

describe('poseFigure', () => {
  // The guide stands in the capture frame: never cut by its edge, head near the top, feet near
  // the bottom, as the thirds grid asks.
  it.each(POSES)('keeps the %s figure inside the 3:4 frame', (pose) => {
    const figure = poseFigure(pose);
    const points = [...coords(figure.body), ...(figure.over ? coords(figure.over) : [])];
    for (const [x, y] of points) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(GUIDE_BOX.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(GUIDE_BOX.height);
    }
    expect(figure.head.cy - figure.head.ry).toBeLessThan(GUIDE_BOX.height * 0.15);
    expect(Math.max(...points.map(([, y]) => y))).toBeGreaterThan(GUIDE_BOX.height * 0.9);
  });

  it('draws the right side as the mirror of the left', () => {
    const left = coords(poseFigure('left').body);
    const right = coords(poseFigure('right').body);
    expect(right).toHaveLength(left.length);
    right.forEach(([x, y], i) => {
      expect(x).toBeCloseTo(GUIDE_BOX.width - left[i][0], 0);
      expect(y).toBeCloseTo(left[i][1], 5);
    });
    expect(poseFigure('right').head.cx).toBe(GUIDE_BOX.width - poseFigure('left').head.cx);
  });

  it('draws the front symmetric about the centre line, and the flex wider than it', () => {
    const xs = coords(poseFigure('front').body).map(([x]) => x);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(GUIDE_BOX.width, 0);
    const flexXs = coords(poseFigure('flex').body).map(([x]) => x);
    expect(Math.max(...flexXs)).toBeGreaterThan(Math.max(...xs));
  });

  it('names each pose its how-to line', () => {
    expect(poseHowToKey('left')).toBe('capture.howTo.left');
  });
});

describe('guideLook', () => {
  // Owner's request, 2026-12-21: low by default, a reference only — yet the outline must still
  // read on any camera image, so it never drops below half.
  it('keeps the outline readable at a low strength and the fill faint', () => {
    expect(guideLook(0.1)).toEqual({ line: 0.6, fill: 0.06 });
    expect(guideLook(0).line).toBe(0.5);
    expect(guideLook(1)).toEqual({ line: 1, fill: 0.6 });
    expect(guideLook(4)).toEqual(guideLook(1));
  });
});
