import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { DayMarks } from '../day-marks';
import { DayMark } from './DayMark';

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

const food = (date: string, entries: number) =>
  renderWithProviders(
    <DayMark kind="food" userId="u1" date={date} today={TODAY} entries={entries} />,
  );
const water = (date: string) =>
  renderWithProviders(<DayMark kind="water" userId="u1" date={date} today={TODAY} />);

// Owner's call, 2026-12-10: a missing number beats a wrong 0. Owner's request, 2026-12-21: each
// mark sits in the card it is about, so each one is its own.
describe("a day's mark", () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
    mockDrinks = [];
    mockMarks = {};
  });

  it('says a past day with nothing logged is unknown already, and offers both marks', async () => {
    await food(PAST, 0);
    expect(
      screen.getByText(
        'Nothing logged: the day reads as unknown and is left out of your averages.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Food: Mark unknown' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Food: Mark fasted' }));
    expect(mockSet).toHaveBeenCalledWith('u1', PAST, 'food', 'fasted');
    expect(mockAnnounce).toHaveBeenCalledWith('Fasted: it counts as a day of 0 kcal.');
  });

  it('offers no fast once food is logged', async () => {
    await food(TODAY, 2);
    expect(screen.getByText('Logged: it counts in your averages.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Food: Mark fasted' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Food: Mark unknown' })).toBeTruthy();
  });

  it('marks the water unknown, never fasted, named for the water', async () => {
    mockDrinks = [{ id: 'w1' }];
    await water(TODAY);
    expect(screen.queryByRole('button', { name: /fasted/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Water: Mark unknown' }));
    expect(mockSet).toHaveBeenCalledWith('u1', TODAY, 'water', 'unknown');
    expect(mockAnnounce).toHaveBeenCalledWith('Marked unknown: left out until you clear it.');
  });

  it('clears a mark, spoken rather than toasted', async () => {
    mockMarks = { food: 'unknown' };
    await food(PAST, 3);
    expect(screen.getByText(/^Marked unknown: its entries stay/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Food: Clear mark' }));
    expect(mockClear).toHaveBeenCalledWith('u1', PAST, 'food');
    expect(mockAnnounce).toHaveBeenCalledWith('Mark cleared.');
  });

  it('draws nothing for a day ahead: planned, never counted', async () => {
    await food('2026-12-12', 1);
    expect(screen.queryByRole('button')).toBeNull();
    await water('2026-12-12');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
