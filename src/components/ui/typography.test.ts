import { describe, expect, it } from 'vitest';

import { THEME_VARS } from '@/theme/tokens';

import {
  BODY_TEXT,
  CARD_TITLE,
  HINT_TEXT,
  ITEM_TITLE,
  LABEL_TEXT,
  LARGE_TITLE,
  LEAD_TEXT,
  META_TEXT,
  SECTION_TITLE,
  VALUE_TEXT,
  withInk,
} from './typography';

type Rgb = [number, number, number];

/** The one `text-ink-*` class a role carries, as its token. */
const inkOf = (classes: string): string => {
  const inks = classes.split(' ').filter((c) => /^text-ink-\d+$/.test(c));
  expect(inks).toHaveLength(1);
  return `--${inks[0].slice('text-'.length)}`;
};

const rgbOf = (token: string): Rgb => THEME_VARS[token].split(' ').map(Number) as Rgb;

/** WCAG 2.x relative luminance and contrast. */
const luminance = ([r, g, b]: Rgb): number => {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const contrast = (a: Rgb, b: Rgb): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// The page, a sheet and a card: every surface text sits on.
const SURFACES = ['--ink-900', '--ink-850', '--ink-800'];

const TITLES = { LARGE_TITLE, SECTION_TITLE, CARD_TITLE, ITEM_TITLE, VALUE_TEXT };
// Copy a lifter reads: sentences, and the names fields and stats go by.
const READ = { BODY_TEXT, LEAD_TEXT, HINT_TEXT, LABEL_TEXT };

describe('the text hierarchy', () => {
  it('draws titles and values at full contrast', () => {
    for (const classes of Object.values(TITLES)) expect(inkOf(classes)).toBe('--ink-50');
  });

  it('gives each role one ink: body 200, lead, hint and label 300, meta 400', () => {
    expect(inkOf(BODY_TEXT)).toBe('--ink-200');
    expect(inkOf(LEAD_TEXT)).toBe('--ink-300');
    expect(inkOf(HINT_TEXT)).toBe('--ink-300');
    expect(inkOf(LABEL_TEXT)).toBe('--ink-300');
    expect(inkOf(META_TEXT)).toBe('--ink-400');
  });

  it('never sets copy a lifter reads in the meta or faint ink', () => {
    for (const classes of Object.values(READ)) {
      expect(['--ink-400', '--ink-500']).not.toContain(inkOf(classes));
    }
  });

  it('steps down from title to body to lead to meta, each one told apart', () => {
    const steps = [CARD_TITLE, BODY_TEXT, LEAD_TEXT, META_TEXT].map((c) =>
      luminance(rgbOf(inkOf(c))),
    );
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThan(steps[i - 1]);
  });

  it('keeps read copy at 7:1 and meta at 4.5:1 on every surface', () => {
    for (const surface of SURFACES) {
      for (const classes of Object.values(READ)) {
        expect(contrast(rgbOf(inkOf(classes)), rgbOf(surface))).toBeGreaterThanOrEqual(7);
      }
      expect(contrast(rgbOf(inkOf(META_TEXT)), rgbOf(surface))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('weighs a value and a title above their label', () => {
    expect(VALUE_TEXT).toContain('font-sans-bold');
    expect(CARD_TITLE).toContain('font-sans-semibold');
    expect(LABEL_TEXT).not.toMatch(/font-sans-(semibold|bold)/);
  });
});

/** The dp a role draws at: an arbitrary `text-[Npx]`, or a pinned step (`tailwind.config.js`). */
const STEPS: Record<string, number> = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20 };
const sizeOf = (classes: string): number => {
  const px = /text-\[(\d+)px\]/.exec(classes);
  if (px) return Number(px[1]);
  const step = /\btext-(xs|sm|base|lg|xl)\b/.exec(classes);
  expect(step).not.toBeNull();
  return STEPS[step![1]];
};

describe('the type scale', () => {
  // Owner's report, 2026-12-21: lead and hint sat 1.75 dp apart, and every hint,
  // label and meta line under Material's 12 sp floor.
  it('steps the sizes down from page to meta', () => {
    expect([LARGE_TITLE, SECTION_TITLE, CARD_TITLE, ITEM_TITLE].map(sizeOf)).toEqual([
      28, 20, 16, 15,
    ]);
    expect([BODY_TEXT, LEAD_TEXT, HINT_TEXT, LABEL_TEXT, META_TEXT].map(sizeOf)).toEqual([
      15, 14, 13, 12, 12,
    ]);
  });

  it('never draws a role under 12 dp', () => {
    for (const classes of [BODY_TEXT, LEAD_TEXT, HINT_TEXT, LABEL_TEXT, META_TEXT]) {
      expect(sizeOf(classes)).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('withInk', () => {
  it("swaps a role's ink and keeps its size", () => {
    expect(withInk(HINT_TEXT, 'text-red-400')).toBe('text-[13px] leading-[19px] text-red-400');
    expect(withInk(LABEL_TEXT, 'text-ink-500')).toBe(
      'font-mono-medium text-xs uppercase tracking-wider text-ink-500',
    );
  });

  it('adds the ink to a role that carries none, and drops it for an empty one', () => {
    expect(withInk('text-xs', 'text-accent')).toBe('text-xs text-accent');
    expect(withInk(BODY_TEXT, '')).toBe('text-[15px] leading-[23px]');
  });
});
