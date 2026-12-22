import { describe, expect, it } from 'vitest';

import { THEME_VARS } from '@/theme/tokens';

import { en } from '@/i18n/en';
import { es } from '@/i18n/es';

import {
  checkinSites,
  isRetiredSite,
  MEASUREMENT_SITES,
  REGION_TOKEN,
  REGIONS,
  regionLabelKey,
  siteHintKey,
  siteLabelKey,
  sitePoseKey,
  sitesByRegion,
  siteTipKey,
} from './sites';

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

// Owner's request, 2026-12-21: one check-in, the same eight sites for everyone.
describe('the check-in sites', () => {
  it('asks every lifter for the same eight, head to toe', () => {
    expect(checkinSites([])).toEqual([
      'neck',
      'shoulders',
      'chest',
      'arm_right',
      'waist',
      'hips',
      'leg_right',
      'calf',
    ]);
  });

  it('always holds what Navy body fat needs: neck, waist and hips', () => {
    expect(checkinSites([])).toEqual(expect.arrayContaining(['neck', 'waist', 'hips']));
  });

  it('shows a retired site only on a day that holds a reading for it', () => {
    expect(checkinSites(['arm_left', 'forearm', 'waist'])).toEqual([
      'neck',
      'shoulders',
      'chest',
      'arm_right',
      'arm_left',
      'forearm',
      'waist',
      'hips',
      'leg_right',
      'calf',
    ]);
    expect(isRetiredSite('arm_left')).toBe(true);
    expect(isRetiredSite('arm_right')).toBe(false);
  });

  it('leaves an id outside the catalogue alone', () => {
    expect(checkinSites(['not-a-site'])).toEqual(checkinSites([]));
  });

  it('keeps every site that ever stored a reading, so old data still names itself', () => {
    const ids = MEASUREMENT_SITES.map((s) => s.id);
    for (const id of [
      'chest',
      'waist',
      'hips',
      'arm_left',
      'arm_right',
      'leg_left',
      'leg_right',
      'neck',
      'shoulders',
      'arm_flexed',
      'forearm',
      'calf',
    ]) {
      expect(ids).toContain(id);
    }
  });

  it('groups the sites by region, in body order, dropping an empty region', () => {
    expect(sitesByRegion(checkinSites([]))).toEqual([
      { region: 'upper', sites: ['neck', 'shoulders', 'chest', 'arm_right'] },
      { region: 'middle', sites: ['waist', 'hips'] },
      { region: 'legs', sites: ['leg_right', 'calf'] },
    ]);
    expect(sitesByRegion(['calf'])).toEqual([{ region: 'legs', sites: ['calf'] }]);
  });

  it('words every site and region in both languages, the how-to included', () => {
    for (const { id } of MEASUREMENT_SITES) {
      for (const key of [siteLabelKey(id), siteHintKey(id), sitePoseKey(id), siteTipKey(id)]) {
        expect(en[key as keyof typeof en]).toBeTruthy();
        expect(es[key as keyof typeof es]).toBeTruthy();
      }
    }
    for (const region of REGIONS)
      expect(en[regionLabelKey(region) as keyof typeof en]).toBeTruthy();
  });
});

describe('region colours', () => {
  const tokens = Object.values(REGION_TOKEN);

  // A marker is a graphic: WCAG asks 3:1 against what it sits on (the card, the page).
  it('clear 3:1 on the card and the page', () => {
    for (const token of tokens) {
      for (const surface of ['--ink-800', '--ink-900']) {
        expect(contrast(rgbOf(token), rgbOf(surface))).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('never borrow a state colour, and each region has its own', () => {
    const states = ['--brand', '--info', '--red-500', '--red-400'].map((t) => THEME_VARS[t]);
    for (const token of tokens) expect(states).not.toContain(THEME_VARS[token]);
    expect(new Set(tokens.map((t) => THEME_VARS[t])).size).toBe(tokens.length);
  });
});
