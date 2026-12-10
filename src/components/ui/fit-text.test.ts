import { describe, expect, it } from 'vitest';

import { FIT_MIN_SCALE, fitIndex } from './fit-text';

describe('fitIndex', () => {
  it('keeps the longest form while it fits, shrunk at most to the floor', () => {
    expect(fitIndex(3, [200, 150, 100], 240)).toBe(0);
    // 200 at 0.8 is 160: still fits 170.
    expect(fitIndex(3, [200, 150, 100], 170)).toBe(0);
    expect(FIT_MIN_SCALE).toBe(0.8);
  });

  it('steps down to the first shorter form that fits', () => {
    expect(fitIndex(3, [300, 150, 100], 170)).toBe(1);
    expect(fitIndex(3, [300, 250, 100], 170)).toBe(2);
  });

  it('shows the shortest, shrunk, when none fits', () => {
    expect(fitIndex(3, [300, 250, 240], 100)).toBe(2);
  });

  it('shows a form not yet measured as it is', () => {
    expect(fitIndex(3, [], 100)).toBe(0);
    expect(fitIndex(3, [300], 100)).toBe(1);
  });

  it('reads a lone form as the only one', () => {
    expect(fitIndex(1, [500], 100)).toBe(0);
    expect(fitIndex(0, [], 100)).toBe(0);
  });
});
