import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { NutritionReports } from './NutritionReports';

// The week's entries are the one read: stubbed per week, keyed by the span the hook asks for.
type Entry = {
  date: string;
  meal: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
};
let mockWeeks: Record<string, Entry[]> = {};
// The week's day marks (`day_marks`), read beside its entries.
let mockMarks: { date: string; kind: string; status: string }[] = [];
const mockAsked: string[] = [];
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('../food-log.repo', () => ({
  entriesBetweenQuery: (_userId: string, from: string) => from,
  dayEntriesQuery: () => 'day',
}));
jest.mock('../day-marks.repo', () => ({
  marksBetweenQuery: () => 'marks',
  dayMarksQuery: () => 'day-marks',
}));
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (from: string) => {
    if (from === 'marks') return { data: mockMarks };
    mockAsked.push(from);
    return { data: mockWeeks[from] ?? [] };
  },
}));

const entry = (date: string, meal: string, kcal: number, p: number, c: number, f: number) => ({
  date,
  meal,
  kcal,
  proteinG: p,
  carbsG: c,
  fatG: f,
  fiberG: 10,
});

// Tuesday 1 December 2026: its week starts on Monday 30 November.
const TODAY = '2026-12-01';
const TARGETS = { kcal: 2200, proteinG: 160, carbsG: 240, fatG: 70 };

describe('NutritionReports', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockAsked.length = 0;
    mockMarks = [];
    mockWeeks = {
      '2026-11-30': [
        entry('2026-11-30', 'breakfast', 500, 30, 60, 10),
        entry('2026-11-30', 'dinner', 1600, 120, 160, 50),
        entry('2026-12-01', 'other', 2300, 140, 250, 75),
      ],
    };
  });

  // Owner's call, 2026-12-10: unknown days enter no average, and the week says how many.
  it("says how many of the week's days are unknown", async () => {
    mockMarks = [{ date: '2026-11-30', kind: 'food', status: 'unknown' }];
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    expect(
      screen.getByText(
        "1 of these 7 days is unknown: your averages leave it out, and it may explain a result you didn't expect.",
      ),
    ).toBeTruthy();
  });

  it('opens on this week, its goal and its average named beside the chart', async () => {
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    expect(mockAsked).toContain('2026-11-30');
    expect(screen.getByText(/^This week · /)).toBeTruthy();
    expect(screen.getByText('2 of 7 days logged')).toBeTruthy();
    expect(screen.getByText('Goal 2,200 kcal')).toBeTruthy();
    expect(screen.getByText('Daily average 2,200 kcal')).toBeTruthy();
    // Today's bar is the one read at rest.
    expect(screen.getByText('2,300')).toBeTruthy();
  });

  it('splits the week by meal, Other included, the shares adding to 100', async () => {
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    // 500 + 1,600 + 2,300 = 4,400 kcal over 2 logged days.
    expect(screen.getByText('12%')).toBeTruthy();
    expect(screen.getByText('36%')).toBeTruthy();
    expect(screen.getByText('52%')).toBeTruthy();
    expect(screen.getByText('1,150 kcal')).toBeTruthy(); // Other, a logged day on average
  });

  it("holds the logged days' nutrients against the goal for those days", async () => {
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    // Calories: 4,400 eaten against 2 × 2,200; protein 290 g against 2 × 160; fiber 30 g
    // against 2 × 30.8 (14 g per 1,000 kcal).
    expect(screen.getAllByText('4,400')).toHaveLength(2);
    expect(screen.getByText('−30')).toBeTruthy();
    expect(screen.getByText('62')).toBeTruthy();
    expect(screen.getByText('−32')).toBeTruthy();
    expect(screen.getByText('Your phase plans 29% / 43% / 28%.')).toBeTruthy();
  });

  // Owner's call, 2026-12-10: each day and each difference reads at a glance, in colour and words.
  it("says each logged day's status against the goal, today only when over", async () => {
    mockWeeks = {
      '2026-11-30': [
        // Monday: 32 % over, well over. Today: far short, but still being eaten.
        entry('2026-11-30', 'dinner', 2900, 150, 300, 90),
        entry('2026-12-01', 'lunch', 1200, 60, 120, 40),
      ],
    };
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    const chart = screen.getByLabelText(/^Calories: /).props.accessibilityLabel as string;
    expect(chart).toContain('Monday · Nov 30 · Well over · 32% 2,900');
    expect(chart).toContain('Tuesday · Dec 1 1,200');
    // Today's bar, read at rest, carries no status.
    expect(screen.getByText('Tuesday · Dec 1')).toBeTruthy();
  });

  // A day marked unknown keeps its entries in the diary but is never judged: it says so instead.
  it('never judges a day marked unknown, nor colours it', async () => {
    mockWeeks = {
      '2026-11-30': [
        entry('2026-11-30', 'dinner', 2900, 150, 300, 90),
        entry('2026-12-01', 'lunch', 1200, 60, 120, 40),
      ],
    };
    mockMarks = [{ date: '2026-11-30', kind: 'food', status: 'unknown' }];
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    const chart = screen.getByLabelText(/^Calories: /).props.accessibilityLabel as string;
    expect(chart).not.toContain('Well over');
    expect(chart).toContain('Monday · Nov 30 · marked unknown');
  });

  it("puts each difference's words under it, the week holding today judged only over", async () => {
    mockWeeks = {
      '2026-11-30': [
        entry('2026-11-30', 'dinner', 2300, 100, 360, 70),
        entry('2026-12-01', 'lunch', 2200, 100, 300, 70),
      ],
    };
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    // Calories 4,500 of 4,400: on target. Carbs 660 of 480: 38 % over. Protein 200 of 320, 38 %
    // short: the week is still being eaten, so not judged yet.
    expect(screen.getByText('+100')).toBeTruthy();
    expect(screen.getAllByText('On target').length).toBeGreaterThan(0);
    expect(screen.getByText('+180')).toBeTruthy();
    expect(screen.getByText('Well over')).toBeTruthy();
    expect(screen.queryByText('Well under')).toBeNull();
  });

  it('judges a week that is over, its shortfalls too', async () => {
    mockWeeks = {
      '2026-11-23': [entry('2026-11-24', 'lunch', 2200, 100, 240, 70)],
    };
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    await fireEvent.press(screen.getByLabelText('Previous week'));
    // Protein 100 of 160 and fiber 10 of 31: both well short.
    expect(screen.getByText('−60')).toBeTruthy();
    expect(screen.getAllByText('Well under')).toHaveLength(2);
  });

  it('steps back a week and returns to this one', async () => {
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    await fireEvent.press(screen.getByLabelText('Previous week'));
    expect(mockAsked).toContain('2026-11-23');
    expect(screen.getAllByText('Nothing logged this week.').length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByText('This week'));
    expect(screen.getByText('2 of 7 days logged')).toBeTruthy();
  });

  it('never steps past this week', async () => {
    await renderWithProviders(<NutritionReports userId="u-1" today={TODAY} targets={TARGETS} />);
    const next = screen.getByLabelText('Next week');
    expect(next.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.queryByText('This week')).toBeNull();
  });
});
