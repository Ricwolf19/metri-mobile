import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { FoodStreak } from './FoodStreak';

let mockDays: string[] = [];
let mockMarks: { date: string; kind: string; status: string }[] = [];
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: string) => ({
    data: query === 'marks' ? mockMarks : mockDays.map((date) => ({ date })),
  }),
}));
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('../streak.repo', () => ({ loggedDaysQuery: () => 'days' }));
jest.mock('../day-marks.repo', () => ({ marksBetweenQuery: () => 'marks' }));

// Wednesday 2 December 2026.
const TODAY = '2026-12-02';

describe('FoodStreak', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockDays = [];
    mockMarks = [];
  });

  it('counts the days in a row and names the days logged this week', async () => {
    mockDays = ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'];
    await renderWithProviders(<FoodStreak userId="u-1" today={TODAY} />);
    expect(screen.getByText('Logged food 4 days in a row.')).toBeTruthy();
    expect(
      screen.getByLabelText('This week, food logged on: Monday, Tuesday, Wednesday'),
    ).toBeTruthy();
  });

  it('keeps a streak through yesterday open until today is logged', async () => {
    mockDays = ['2026-12-01'];
    await renderWithProviders(<FoodStreak userId="u-1" today={TODAY} />);
    expect(screen.getByText('Logged food yesterday. Log today to keep it going.')).toBeTruthy();
  });

  // Owner's call, 2026-12-10: a fast is a day kept, a day marked unknown is not.
  it('counts a fast and leaves out a day marked unknown', async () => {
    mockDays = ['2026-11-30', '2026-12-02'];
    mockMarks = [
      { date: '2026-12-01', kind: 'food', status: 'fasted' },
      { date: '2026-11-30', kind: 'food', status: 'unknown' },
    ];
    await renderWithProviders(<FoodStreak userId="u-1" today={TODAY} />);
    expect(screen.getByText('Logged food 2 days in a row.')).toBeTruthy();
    expect(screen.getByLabelText('This week, food logged on: Tuesday, Wednesday')).toBeTruthy();
  });

  it('invites a first day, never a failure, with nothing logged', async () => {
    await renderWithProviders(<FoodStreak userId="u-1" today={TODAY} />);
    expect(screen.getByText('Log a food today to start a streak.')).toBeTruthy();
    expect(screen.getByLabelText('This week, no food logged yet')).toBeTruthy();
  });
});
