import { describe, expect, it } from 'vitest';

import { doneArt, figureSide } from './done-card-art';

const THEME = { brand: '#a3e635' };

describe('doneArt', () => {
  it('draws the still where the exercise has frames', () => {
    expect(doneArt('barbell-bench-press', null, THEME)).toEqual({
      kind: 'still',
      visualId: 'barbell-bench-press',
    });
  });

  it('draws the muscles where it has none: prime movers in the brand, helpers at half', () => {
    const art = doneArt(
      null,
      { primary: ['chest'], secondary: ['triceps', 'front_delts'], category: 'chest' },
      THEME,
    );
    expect(art.kind).toBe('muscles');
    if (art.kind !== 'muscles') return;
    expect(art.fills.get('chest')).toEqual({ color: '#a3e635', weight: 1 });
    expect(art.fills.get('triceps')).toEqual({ color: '#a3e63580', weight: 0.5 });
    expect(art.fills.has('quads')).toBe(false);
    expect(art.side).toBe('front');
  });

  it('turns the figure to the back for a pull', () => {
    const art = doneArt(
      null,
      { primary: ['lats', 'mid_back'], secondary: ['biceps', 'rear_delts'], category: 'back' },
      THEME,
    );
    expect(art.kind === 'muscles' && art.side).toBe('back');
  });

  it('falls back to the category when the exercise names no muscles', () => {
    const art = doneArt(null, { primary: null, secondary: null, category: 'legs' }, THEME);
    expect(art.kind === 'muscles' && art.fills.size).toBeGreaterThan(0);
  });

  it('draws the bare figure for an exercise nothing is known of', () => {
    const art = doneArt(null, null, THEME);
    expect(art.kind === 'muscles' && art.fills.size).toBe(0);
    expect(art.kind === 'muscles' && art.side).toBe('front');
  });
});

describe('figureSide', () => {
  it('faces where most of the work is, front on a tie', () => {
    expect(figureSide(new Map([['hamstrings', 1]]))).toBe('back');
    expect(figureSide(new Map([['quads', 1]]))).toBe('front');
    expect(
      figureSide(
        new Map([
          ['quads', 1],
          ['glutes', 1],
        ]),
      ),
    ).toBe('front');
  });
});
