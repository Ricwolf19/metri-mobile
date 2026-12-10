import { describe, expect, it } from 'vitest';

import { THEME_VARS } from '@/theme/tokens';

import { MACRO_TOKEN, MEAL_TOKEN, STATUS_TOKEN, WATER_TOKEN } from './colors';
import { MEALS } from './diary';

type Rgb = [number, number, number];

const rgbOf = (token: string): Rgb => THEME_VARS[token].split(' ').map(Number) as Rgb;

/** WCAG 2.x relative luminance. */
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

const SERIES = [...Object.values(MEAL_TOKEN), ...Object.values(MACRO_TOKEN), WATER_TOKEN];

describe('nutrition colours', () => {
  it('names a token for every meal, in the tokens table', () => {
    for (const meal of MEALS) expect(THEME_VARS[MEAL_TOKEN[meal]]).toBeDefined();
    for (const token of SERIES) expect(THEME_VARS[token]).toMatch(/^\d+ \d+ \d+$/);
  });

  // A series is a graphic: WCAG asks 3:1 against what it sits on (the card, the page).
  it('clears 3:1 on the card and the page', () => {
    for (const token of SERIES) {
      for (const surface of ['--ink-800', '--ink-900']) {
        expect(contrast(rgbOf(token), rgbOf(surface))).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('never borrows a state colour: brand is active, info is a note, red is a failure', () => {
    const states = ['--brand', '--info', '--red-500', '--red-400'].map((t) => THEME_VARS[t]);
    for (const token of SERIES) expect(states).not.toContain(THEME_VARS[token]);
  });

  // Owner's call, 2026-12-10: the status layer (over / short of a target) is its own, apart
  // from every series, and its colours also paint words.
  it('gives the status levels tokens that clear 4.5:1 on the card and the page', () => {
    for (const token of Object.values(STATUS_TOKEN)) {
      expect(THEME_VARS[token]).toMatch(/^\d+ \d+ \d+$/);
      for (const surface of ['--ink-800', '--ink-900']) {
        expect(contrast(rgbOf(token), rgbOf(surface))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('keeps the status layer apart from the series, brand and info, each level its own', () => {
    const status = Object.values(STATUS_TOKEN).map((t) => THEME_VARS[t]);
    const others = [...SERIES, '--brand', '--info'].map((t) => THEME_VARS[t]);
    for (const value of status) expect(others).not.toContain(value);
    expect(new Set(status).size).toBe(status.length);
    // The alert IS the error red: an alert reads as one.
    expect(THEME_VARS[STATUS_TOKEN.alert]).toBe(THEME_VARS['--red-400']);
  });

  it('gives each meal, and each macro, a colour of its own', () => {
    const meals = Object.values(MEAL_TOKEN).map((t) => THEME_VARS[t]);
    const macros = Object.values(MACRO_TOKEN).map((t) => THEME_VARS[t]);
    expect(new Set(meals).size).toBe(meals.length);
    expect(new Set(macros).size).toBe(macros.length);
  });
});
