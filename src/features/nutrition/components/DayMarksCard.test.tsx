import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { DayMarks } from '../day-marks';
import { DayMarksCard } from './DayMarksCard';

jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
// The day's drinks, as the live read would give them.
let mockDrinks: { id: string }[] = [];
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: () => ({ data: mockDrinks, updatedAt: 1 }),
}));
jest.mock('../water.repo', () => ({ dayWaterQuery: () => ({}) }));
let mockMarks: DayMarks = {};
jest.mock('../useDiary', () => ({ useDayMarks: () => mockMarks }));
const mockSet = jest.fn(() => true);
const mockClear = jest.fn();
jest.mock('../day-marks.repo', () => ({
  setDayMark: (...args: unknown[]) => mockSet(...(args as [])),
  clearDayMark: (...args: unknown[]) => mockClear(...(args as [])),
}));
const mockAnnounce = jest.fn();
jest.mock('@/lib/announce', () => ({ announce: (m: string) => mockAnnounce(m) }));

const PAST = '2026-12-08';
const TODAY = '2026-12-10';

const show = (date: string, entries: number) =>
  renderWithProviders(<DayMarksCard userId="u1" date={date} today={TODAY} entries={entries} />);

// Owner's call, 2026-12-10: a missing number beats a wrong 0.
describe("the day's marks", () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockDrinks = [];
    mockMarks = {};
  });

  it('says a past day with nothing logged is unknown already, and offers both marks', async () => {
    await show(PAST, 0);
    expect(
      screen.getByText(
        'Nothing logged: the day reads as unknown and is left out of your averages.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Food: Mark fasted' }));
    expect(mockSet).toHaveBeenCalledWith('u1', PAST, 'food', 'fasted');
    expect(mockAnnounce).toHaveBeenCalledWith('Fasted: it counts as a day of 0 kcal.');
  });

  it('offers no fast once food is logged, and marks the water unknown', async () => {
    mockDrinks = [];
    await show(TODAY, 2);
    expect(screen.getByText('Logged: it counts in your averages.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Food: Mark fasted' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Water: Mark unknown' }));
    expect(mockSet).toHaveBeenCalledWith('u1', TODAY, 'water', 'unknown');
  });

  it('clears a mark, spoken rather than toasted', async () => {
    mockMarks = { food: 'unknown' };
    mockDrinks = [{ id: 'w1' }];
    await show(PAST, 3);
    expect(screen.getByText(/^Marked unknown: its entries stay/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Food: Clear mark' }));
    expect(mockClear).toHaveBeenCalledWith('u1', PAST, 'food');
    expect(mockAnnounce).toHaveBeenCalledWith('Mark cleared.');
  });

  it('draws nothing for a day ahead: planned, never counted', async () => {
    await show('2026-12-12', 1);
    expect(screen.queryByText("This day's log")).toBeNull();
  });
});
