import { describe, expect, it, vi } from 'vitest';

import { en, type TranslationKey } from '@/i18n/en';
import { es } from '@/i18n/es';
import type { TFunction } from '@/i18n';
import { interpolate } from '@/i18n/interpolate';

import type { InboxMessage } from './types';

// `@/lib/env` (the web links) reads `expo-constants`, which needs the React Native globals.
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));

const { WEB_URL } = await import('@/lib/env');
const { messageCopy, messageLink, newsLink, targetLink } = await import('./copy');
const { WHATS_NEW } = await import('./whats-new');

const translator =
  (dict: Record<TranslationKey, string>): TFunction =>
  (key, vars) =>
    interpolate(dict[key], vars, 'comma-point');

const t = translator(en);
const D = '2026-12-02';

const EVERY_RULE: InboxMessage[] = [
  { id: 'a', date: D, rule: 'not-training', days: 5, plannedToday: true },
  { id: 'b', date: D, rule: 'not-training', days: 8, plannedToday: false },
  { id: 'c', date: D, rule: 'volume-high', muscles: ['chest'], topSets: 21 },
  { id: 'd', date: D, rule: 'volume-high', muscles: ['chest', 'quads'], topSets: 22.5 },
  { id: 'e', date: D, rule: 'volume-none', muscles: ['biceps'], days: 14 },
  { id: 'f', date: D, rule: 'volume-none', muscles: ['biceps', 'quads'], days: 14 },
  { id: 'g', date: D, rule: 'kcal-off', averageKcal: 2400, targetKcal: 2000, days: 4 },
  { id: 'h', date: D, rule: 'kcal-off', averageKcal: 1600, targetKcal: 2000, days: 5 },
  { id: 'i', date: D, rule: 'protein-low', shortDays: 3, days: 5, targetG: 150, unknownDays: 2 },
  { id: 'j', date: D, rule: 'weigh-in', days: 12 },
  { id: 'k', date: D, rule: 'roadmap' },
  { id: 'l', date: D, rule: 'quiz' },
  { id: 'm', date: D, rule: 'highlights', period: '2026-11' },
  { id: 'n', date: D, rule: 'highlights', period: '2026' },
];

describe('the words of a note', () => {
  it.each([
    ['en', en],
    ['es', es],
  ] as const)('fills every slot of every rule in %s', (_, dict) => {
    const write = translator(dict);
    for (const m of EVERY_RULE) {
      const { title, body } = messageCopy(m, write);
      expect(title).not.toMatch(/[{}]/);
      expect(body).not.toMatch(/[{}]/);
      expect(title).not.toBe('');
    }
  });

  it('names the muscle and the range', () => {
    expect(messageCopy(EVERY_RULE[2], t)).toEqual({
      title: 'Chest: over 20 sets this week',
      body: '21 sets since Monday. Past the 10–20 range, more sets rarely help. More weight, or more reps on the same sets, is the progress that counts.',
    });
    expect(messageCopy(EVERY_RULE[3], t).body).toMatch(/^Chest, Quads, with up to 22\.5 sets/);
  });

  it("says over or under in words and percent, with the lifter's numbers", () => {
    expect(messageCopy(EVERY_RULE[6], t).title).toBe('Eating 20% over your target');
    expect(messageCopy(EVERY_RULE[6], t).body).toMatch(
      /^2,400 kcal a day on average over the 4 days/,
    );
    expect(messageCopy(EVERY_RULE[7], t).title).toBe('Eating 20% under your target');
  });

  // Owner's call, 2026-12-10: a note read on a week with unknown days says so.
  it('says how many days were unknown, and nothing when none were', () => {
    expect(messageCopy(EVERY_RULE[6], t).body).not.toMatch(/unknown/);
    expect(messageCopy(EVERY_RULE[8], t).body).toMatch(
      /close the gap\. 2 days this week are unknown\. The average leaves them out/,
    );
    expect(
      messageCopy({ ...EVERY_RULE[6], rule: 'kcal-off', unknownDays: 1 } as InboxMessage, t).body,
    ).toMatch(/1 day this week is unknown/);
  });

  it('tells a training day from the day after one', () => {
    expect(messageCopy(EVERY_RULE[0], t).title).toBe('5 days without training');
    expect(messageCopy(EVERY_RULE[0], t).body).toMatch(/^Today is a training day/);
    expect(messageCopy(EVERY_RULE[1], t).body).toMatch(/^Yesterday was a training day/);
  });
});

describe('where a tap goes', () => {
  it('switches tab or opens a screen inside the app', () => {
    expect(targetLink('train', 'en')).toEqual({ href: '/(tabs)/training' });
    expect(targetLink('checkin', 'es')).toEqual({ href: '/body/checkin' });
  });

  it("opens metrifitness.com's page in the app's language", () => {
    expect(targetLink('roadmap', 'en')).toEqual({ url: `${WEB_URL}/roadmap` });
    expect(targetLink('roadmap', 'es')).toEqual({ url: `${WEB_URL}/es/ruta` });
    expect(targetLink('quiz', 'es')).toEqual({ url: `${WEB_URL}/es/test` });
  });

  it("follows a what's-new item's link, or none", () => {
    const web = WHATS_NEW.find((i) => i.id === 'web-roadmap')!;
    expect(newsLink(web, 'es')).toEqual({ url: `${WEB_URL}/es/ruta` });
    const app = WHATS_NEW.find((i) => i.id === 'week-sets')!;
    expect(newsLink(app, 'en')).toEqual({ href: '/(tabs)/metrics' });
    expect(
      newsLink(
        WHATS_NEW.find((i) => i.id === 'inbox')!,
        'en',
      ),
    ).toBeNull();
  });
});

// Owner's request, 2026-12-21.
describe('a highlights note', () => {
  it('names a year, and opens the period it is about', () => {
    expect(messageCopy(EVERY_RULE[13], t).title).toBe('Your 2026 in metri is ready');
    expect(messageLink(EVERY_RULE[12], 'en')).toEqual({
      href: { pathname: '/highlights', params: { period: '2026-11' } },
    });
    expect(messageLink(EVERY_RULE[0], 'en')).toEqual({ href: '/(tabs)/training' });
  });
});
