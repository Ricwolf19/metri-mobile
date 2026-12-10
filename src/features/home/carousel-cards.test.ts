import { describe, expect, it } from 'vitest';

import type { Announcement } from '@/features/announcements/data';
import { getDocById } from '@/features/docs';
import { tipForDate, tipForDay } from '@/features/notifications/tips';
import { dayNumber } from '@/lib/date';

import { homeCards, type HomeCardInput, type SnoozableCard } from './carousel-cards';
import { docTeaser } from './guides';

const base: HomeCardInput = {
  announcements: [],
  localOnly: false,
  widgetAbsent: false,
  snoozed: new Set<SnoozableCard>(),
  phase: null,
  day: 0,
};

const kinds = (input: Partial<HomeCardInput>) =>
  homeCards({ ...base, ...input }).map((card) => card.kind);

const NEWS: Announcement = {
  id: 'beta-2',
  kind: 'info',
  titleKey: 'ann.seeMore',
  bodyKey: 'ann.dismiss',
};

describe("Home's carousel", () => {
  it('always carries the reading: two guides, a tip and the knowledge base', () => {
    expect(kinds({})).toEqual(['guide', 'guide', 'tip', 'guides']);
  });

  it('leads with what is news, then the promos', () => {
    expect(
      kinds({
        announcements: [NEWS],
        localOnly: true,
        widgetAbsent: true,
      }),
    ).toEqual(['announcement', 'account', 'widget', 'guide', 'guide', 'tip', 'guides']);
  });

  it('pitches an account to a device-only lifter alone', () => {
    expect(kinds({ localOnly: false })).not.toContain('account');
    expect(kinds({ localOnly: true })).toContain('account');
  });

  // Unknown (iOS, or a check still pending) is never "absent".
  it('pitches the widget only when it is known to be missing', () => {
    expect(kinds({ widgetAbsent: false })).not.toContain('widget');
    expect(kinds({ widgetAbsent: true })).toContain('widget');
  });

  it('leaves out a promo the lifter put away, and keeps the rest', () => {
    const snoozed = new Set<SnoozableCard>(['account', 'widget', 'guides']);
    expect(kinds({ localOnly: true, widgetAbsent: true, snoozed })).toEqual([
      'guide',
      'guide',
      'tip',
    ]);
  });

  it('picks the guides for the phase running', () => {
    const guides = homeCards({ ...base, phase: 'cut' }).flatMap((card) =>
      card.kind === 'guide' ? [card.docId] : [],
    );
    expect(guides).toEqual(['breaking-a-plateau', 'fat-loss-myths']);
  });

  it('gives every card its own key', () => {
    const cards = homeCards({
      ...base,
      announcements: [NEWS, { ...NEWS, id: 'beta-3' }],
      localOnly: true,
      widgetAbsent: true,
    });
    expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length);
  });
});

// The owner's "For you with nothing in it": whatever the phase, the day and the promos put
// away, the carousel has a card, and every card it has draws something in both languages (a
// guide that resolves, a tip with words).
describe('never an empty carousel', () => {
  const PHASES = [null, 'cut', 'bulk', 'maintain', 'recomp'] as const;
  const DAYS = [0, 1, 2, 3, 4, 5, 6, dayNumber('2026-12-03'), dayNumber('2027-02-28')];
  const FLAGS = [false, true];
  const PROMOS: SnoozableCard[] = ['account', 'widget', 'guides'];
  // Every subset of the promos, put away.
  const SNOOZES = Array.from(
    { length: 1 << PROMOS.length },
    (_, mask) => new Set(PROMOS.filter((_, i) => mask & (1 << i))),
  );

  it('always holds a card that draws something, in either language', () => {
    let checked = 0;
    for (const phase of PHASES)
      for (const day of DAYS)
        for (const local of FLAGS)
          for (const snoozed of SNOOZES) {
            const cards = homeCards({
              ...base,
              phase,
              day,
              localOnly: local,
              widgetAbsent: !local,
              snoozed,
            });
            const label = `${phase} day ${day} local ${local}`;
            expect(cards.length, label).toBeGreaterThan(0);
            for (const locale of ['en', 'es'] as const) {
              for (const card of cards) {
                if (card.kind === 'guide') {
                  const doc = getDocById(locale, card.docId);
                  expect(doc?.title, `${label} ${locale} ${card.docId}`).toBeTruthy();
                  expect(docTeaser(doc?.body ?? ''), `${label} ${locale}`).toBeTruthy();
                }
                if (card.kind === 'tip') {
                  const tip = tipForDay(locale, day);
                  expect(tip.title && tip.body, `${label} ${locale} tip`).toBeTruthy();
                }
              }
            }
            checked++;
          }
    expect(checked).toBe(PHASES.length * DAYS.length * FLAGS.length * SNOOZES.length);
  });
});

describe('the day count', () => {
  it('moves on by one at each date, across months and years', () => {
    expect(dayNumber('1970-01-01')).toBe(0);
    expect(dayNumber('2026-12-01') + 1).toBe(dayNumber('2026-12-02'));
    expect(dayNumber('2026-12-31') + 1).toBe(dayNumber('2027-01-01'));
    expect(dayNumber('2028-02-28') + 2).toBe(dayNumber('2028-03-01'));
  });
});

describe('the tip of the day', () => {
  it('walks the whole pool, one tip a day, before one comes back', () => {
    const seen = new Set<string>();
    let day = dayNumber('2026-12-01');
    while (!seen.has(tipForDay('en', day).title)) seen.add(tipForDay('en', day++).title);
    expect(seen.size).toBeGreaterThanOrEqual(14);
  });

  // The card and the day's notification are one tip, in either language.
  it('is the tip the notification sends that day', () => {
    for (const date of ['2026-12-01', '2026-12-04', '2027-01-15']) {
      expect(tipForDay('en', dayNumber(date))).toEqual(tipForDate('en', date));
      expect(tipForDay('es', dayNumber(date))).toEqual(tipForDate('es', date));
    }
  });
});
