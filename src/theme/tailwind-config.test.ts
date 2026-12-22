/// <reference types="node" />
import { createRequire } from 'node:module';

import resolveConfig from 'tailwindcss/resolveConfig';
import { describe, expect, it } from 'vitest';

import { CARD_GUTTER, SCREEN_GUTTER, TIGHT_GUTTER, TOP_BAR_GAP } from '@/components/ui/gutter';

const load = createRequire(import.meta.url);

/** NativeWind's rem in dp (its metro `inlineRem` default). */
const REM = 14;

/** The app's config resolved as NativeWind compiles it: its preset, then our extensions. */
const theme = resolveConfig(load('../../tailwind.config.js')).theme as unknown as Record<
  string,
  Record<string, unknown>
>;

/** Every scale built on `spacing` that sizes or spaces a control. */
const SCALES = [
  'spacing',
  'height',
  'width',
  'size',
  'minHeight',
  'minWidth',
  'maxWidth',
  'padding',
  'margin',
  'gap',
  'inset',
];

describe('tailwind spacing', () => {
  // NativeWind's rem is 14 dp, so the stock 2.75rem `11` is 38.5 dp: a "44 dp"
  // `min-h-11` fell short of the touch floor everywhere it was written.
  it('pins the control steps to exact dp in every scale built on spacing', () => {
    for (const scale of SCALES) {
      const { 10: ten, 11: eleven, 12: twelve } = theme[scale];
      expect({ scale, ten, eleven, twelve }).toEqual({
        scale,
        ten: '40px',
        eleven: '44px',
        twelve: '48px',
      });
    }
  });

  it('leaves the other steps on rem', () => {
    expect(theme.spacing[9]).toBe('2.25rem');
    expect(theme.spacing[14]).toBe('3.5rem');
  });

  // A strip's `bleed` must equal the padding it runs through: short of it, the
  // fade stopped before the edge again; past it, the strip overran the box.
  it('keeps each gutter constant equal to the padding class it names', () => {
    const dp = (step: string) => parseFloat(theme.padding[step] as string) * REM;
    expect(dp('5')).toBe(SCREEN_GUTTER); // px-5
    expect(dp('5')).toBe(CARD_GUTTER); // Card's p-5
    expect(dp('4')).toBe(TIGHT_GUTTER); // p-4 / px-4
  });

  // The room under the top bar is a style on a list and a class on a pinned
  // search: both must leave the same gap, or the first block moves screen to screen.
  it('keeps the top bar gap equal to the padding class it names', () => {
    const dp = (step: string) => parseFloat(theme.padding[step] as string) * REM;
    expect(dp('2')).toBe(TOP_BAR_GAP); // pt-2
  });
});

describe('tailwind type', () => {
  // Type is pinned to px, not rem (owner's report, 2026-12-21): at a 14 dp rem
  // `text-xs` drew 10.5 dp and `text-sm` 12.25, under the platforms' floors.
  it("draws each text step at Tailwind's nominal px with its line height", () => {
    expect(theme.fontSize.xs).toEqual(['12px', { lineHeight: '16px' }]);
    expect(theme.fontSize.sm).toEqual(['14px', { lineHeight: '20px' }]);
    expect(theme.fontSize.base).toEqual(['16px', { lineHeight: '24px' }]);
    expect(theme.fontSize.lg).toEqual(['18px', { lineHeight: '28px' }]);
    expect(theme.fontSize.xl).toEqual(['20px', { lineHeight: '28px' }]);
    expect(theme.fontSize['2xl']).toEqual(['24px', { lineHeight: '32px' }]);
  });

  it('pins the numbered line heights to the px they name', () => {
    expect(theme.lineHeight[4]).toBe('16px');
    expect(theme.lineHeight[5]).toBe('20px');
    expect(theme.lineHeight[6]).toBe('24px');
    expect(theme.lineHeight[9]).toBe('36px');
  });
});
